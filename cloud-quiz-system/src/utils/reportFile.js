import { scoreOf, percent } from "./assessment.js";

export function reportRows(attempts, stamp) {
  return [
    ["Student","Quiz","Submitted (local)","Score","Total","Percentage","Alerts","Monitoring events","Flagged"],
    ...attempts.map(a => {
      const value = scoreOf(a);
      return [a.name, a.title || "Quiz", stamp(a.submittedAt),
        value === null ? "" : Number(a.score), value === null ? "" : Number(a.total),
        value === null ? "Ungraded" : percent(value),
        a.activityCount || 0, a.aiDetections?.length || 0, a.suspiciousActivity ? "Yes" : "No"];
    }),
  ];
}

// Draw with browser fonts so non-Latin names render without shipping an extra font.
export async function reportPDF(rows) {
  const images = [];
  const canvas = document.createElement("canvas");
  canvas.width = 1684;
  canvas.height = 1190;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("PDF export is unavailable in this browser.");
  const data = rows.slice(1);
  const perPage = 16;
  for (let offset=0; offset<data.length; offset+=perPage) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0,0,1684,1190);
    ctx.fillStyle = "#103d33";
    ctx.font = "bold 40px sans-serif";
    ctx.fillText("EdCue   /   Assessment report",60,86);
    ctx.font = "24px sans-serif";
    ctx.fillText(data.length + " attempts   ·   " + new Date().toLocaleDateString(),60,133);
    ctx.fillText("Page " + (1+offset/perPage) + " of " + Math.ceil(data.length/perPage),1420,133);
    const columns = [72,374,708,1000,1200,1310,1440,1620];
    function line(values, y, heading) {
      ctx.font = (heading ? "bold " : "") + "21px sans-serif";
      values.forEach((v,i) => {
        const width = columns[i+1]-columns[i]-14;
        let label = String(v ?? "").replace(/\s+/g," ");
        if (ctx.measureText(label).width > width) {
          const chars = Array.from(label).slice(0,80);
          while (chars.length && ctx.measureText(chars.join("")+"…").width > width) chars.pop();
          label = chars.join("")+"…";
        }
        ctx.fillText(label,columns[i],y);
      });
    }
    ctx.fillRect(60,176,1564,58);
    ctx.fillStyle = "white";
    line(["Student","Quiz","Submitted (local)","Score","Alerts","Events","Flagged"],214,true);
    data.slice(offset,offset+perPage).forEach(([name,title,date,score,total,pct,alerts,events,flagged],i) => {
      const top = 234 + i*53;
      ctx.fillStyle = i%2 ? "#eff6f1" : "#ffffff";
      ctx.fillRect(60,top,1564,53);
      ctx.fillStyle = "#143d34";
      line([name,title,date,total ? score+"/"+total+" · "+pct : pct,alerts,events,flagged],top+34,false);
    });
    ctx.font = "19px sans-serif";
    ctx.fillText("Confidential   ·   Export Excel for full-length names and titles. Flags require teacher review.",60,1140);
    const blob = await new Promise(resolve => canvas.toBlob(resolve,"image/jpeg",0.93));
    if (!blob) throw Error("PDF generation failed. Try a smaller selection.");
    images.push(blob);
  }
  return pdfPages(images);
}

export function pdfPages(images) {
  const parts = [], offsets = [];
  let size = 0;
  function add(value) {
    parts.push(value);
    size += typeof value === "string" ? value.length : value.size;
  }
  function object(id, body) {
    offsets[id] = size;
    add(id+" 0 obj\n"+body+"\nendobj\n");
  }
  add("%PDF-1.4\n");
  object(1,"<< /Type /Catalog /Pages 2 0 R >>");
  object(2,"<< /Type /Pages /Count "+images.length+" /Kids ["+images.map((_,i)=>(3+3*i)+" 0 R").join(" ")+"] >>");
  images.forEach((image,i)=>{
    const n = 3+i*3;
    object(n,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im "+(n+2)+" 0 R >> >> /Contents "+(n+1)+" 0 R >>");
    const command = "q 842 0 0 595 0 0 cm /Im Do Q";
    object(n+1,"<< /Length "+command.length+" >>\nstream\n"+command+"\nendstream");
    offsets[n+2] = size;
    add((n+2)+" 0 obj\n<< /Type /XObject /Subtype /Image /Width 1684 /Height 1190 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+image.size+" >>\nstream\n");
    add(image);
    add("\nendstream\nendobj\n");
  });
  const start = size;
  add("xref\n0 "+offsets.length+"\n0000000000 65535 f \n");
  for (const pos of offsets.slice(1)) add(String(pos).padStart(10,"0")+" 00000 n \n");
  add("trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n");
  return new Blob(parts,{type:"application/pdf"});
}
