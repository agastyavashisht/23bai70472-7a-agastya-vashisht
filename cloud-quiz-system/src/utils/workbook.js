// A single text-and-number worksheet. Explicit inline strings keep data out of formulas.
const utf8 = new TextEncoder();
const decode = bytes => new TextDecoder().decode(bytes);
const xml = s => String(s ?? "").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const u16 = n => [n & 255, (n >>> 8) & 255];
const u32 = n => [...u16(n), ...u16(n >>> 16)];
function crc(bytes) {
  let value = -1;
  for (const byte of bytes) {
    value ^= byte;
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return ~value >>> 0;
}
function zip(files) {
  const parts = [], directory = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = utf8.encode(path), bytes = utf8.encode(content);
    const record = [20,0,0,0,0,0,0,0,33,0,...u32(crc(bytes)),...u32(bytes.length),
      ...u32(bytes.length),...u16(name.length),0,0];
    const header = new Uint8Array([80,75,3,4,...record,...name]);
    parts.push(header, bytes);
    directory.push(80,75,1,2,20,0,...record,0,0,0,0,0,0,0,0,0,0,...u32(offset),...name);
    offset += header.length + bytes.length;
  }
  const count = u16(parts.length / 2);
  return new Blob([...parts, new Uint8Array([...directory,80,75,5,6,0,0,0,0,...count,...count,
    ...u32(directory.length),...u32(offset),0,0])], {
    type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function workbook(rows) {
  const ns = "http://schemas.openxmlformats.org/";
  const rel = ns + "officeDocument/2006/relationships";
  const main = ns + "spreadsheetml/2006/main";
  const link = (type, target) => '<Relationships xmlns="' + ns + 'package/2006/relationships"><Relationship Id="rId1" Type="' + rel + '/' + type + '" Target="' + target + '"/></Relationships>';
  const body = rows.map((row, i) => '<row r="' + (i + 1) + '">' + row.map((value, j) => {
    const cell = '<c r="' + String.fromCharCode(65+j) + (i+1) + '"';
    return Number.isFinite(value) ? cell + '><v>' + value + '</v></c>' :
      cell + ' t="inlineStr"><is><t xml:space="preserve">' + xml(value) + '</t></is></c>';
  }).join("") + "</row>").join("");
  return zip({
    "[Content_Types].xml": '<Types xmlns="' + ns + 'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": link("officeDocument","xl/workbook.xml"),
    "xl/workbook.xml": '<workbook xmlns="' + main + '" xmlns:r="' + rel + '"><sheets><sheet name="EdCue" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels": link("worksheet","worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml": '<worksheet xmlns="' + main + '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="2" width="36" customWidth="1"/><col min="3" max="12" width="23" customWidth="1"/></cols><sheetData>' + body + '</sheetData></worksheet>',
  });
}

export async function unzip(buffer) {
  const bytes = new Uint8Array(buffer), view = new DataView(buffer);
  const short = n => view.getUint16(n,true), long = n => view.getUint32(n,true);
  let end = bytes.length - 22;
  while (end >= 0 && long(end) !== 0x06054b50) end--;
  if (end < 0 || short(end+10) > 512) throw Error("Choose a standard .xlsx workbook.");
  const files = new Map();
  let budget = 8000000, p = long(end+16);
  for (let i=0; i<short(end+10); i++) {
    if (long(p) !== 0x02014b50) throw Error("Invalid workbook directory.");
    const path = decode(bytes.subarray(p+46,p+46+short(p+28)));
    const local = long(p+42), length = long(p+20), method = short(p+10), expected = long(p+16);
    p += 46 + short(p+28) + short(p+30) + short(p+32);
    if (!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(path)) continue;
    if (long(local) !== 0x04034b50 || ![0,8].includes(method)) throw Error("Unsupported workbook compression.");
    const start = local+30+short(local+26)+short(local+28);
    const blob = new Blob([bytes.subarray(start,start+length)]);
    const stream = method ? blob.stream().pipeThrough(new DecompressionStream("deflate-raw")) : blob.stream();
    const reader = stream.getReader(), chunks = [];
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      budget -= value.length;
      if (budget < 0) { await reader.cancel(); throw Error("Workbook is too large. Use the template."); }
      chunks.push(value);
    }
    const raw = new Uint8Array(await new Blob(chunks).arrayBuffer());
    if (crc(raw) !== expected) throw Error("Workbook is damaged.");
    files.set(path,decode(raw));
  }
  return files;
}

export async function readWorkbook(buffer) {
  const files = await unzip(buffer);
  function parse(path) {
    const value = files.get(path);
    if (!value || /<!DOCTYPE/i.test(value)) throw Error("Use the EdCue template with data on sheet 1.");
    const doc = new DOMParser().parseFromString(value,"application/xml");
    if (doc.querySelector("parsererror")) throw Error("Invalid worksheet.");
    return doc;
  }
  const strings = files.has("xl/sharedStrings.xml") ?
    Array.from(parse("xl/sharedStrings.xml").querySelectorAll("si"), el => el.textContent) : [];
  const rows = [];
  for (const row of parse("xl/worksheets/sheet1.xml").querySelectorAll("sheetData row")) {
    const data = [];
    for (const cell of row.querySelectorAll("c")) {
      if (cell.querySelector("f")) throw Error("Replace formulas with values before importing.");
      const address = cell.getAttribute("r") || "";
      if (!/^[A-Z]\d+$/.test(address)) throw Error("Use columns A to G in the template.");
      const type = cell.getAttribute("t"), value = cell.querySelector("v")?.textContent || "";
      data[address.charCodeAt(0)-65] = type === "s" ? strings[Number(value)] :
        type === "inlineStr" ? cell.querySelector("is")?.textContent : value;
    }
    if (data.some(Boolean)) rows.push(data);
    if (rows.length > 101) throw Error("Import at most 100 questions per file.");
  }
  return rows;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
