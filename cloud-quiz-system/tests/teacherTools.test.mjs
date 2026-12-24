import test from "node:test";
import assert from "node:assert/strict";
import { begin, grade, publicSession } from "../backend/examLogic.js";
import { csv, questionsFromRows, template } from "../src/utils/questionImport.js";
import { workbook, unzip } from "../src/utils/workbook.js";
import { reportRows, pdfPages } from "../src/utils/reportFile.js";

test("shuffle and sample preserve answer keys, source and resume order", () => {
  const questions = Array.from({length:12},(_,i)=>({
    id:String(i), questionText:"Item "+i, options:["a","b","c","d"], correctIndex:i%4,
  }));
  const original = structuredClone(questions);
  const quiz = {duration:10, shuffleQuestions:true, shuffleOptions:true, drawCount:6};
  for(let n=0;n<100;n++) {
    const session = begin(quiz,questions,"s","attempt",1);
    assert.equal(new Set(session.questions.map(q=>q.id)).size,6);
    session.progress.answers = Object.fromEntries(session.questions.map(q=>[q.id,q.options.indexOf("abcd"[q.id%4])]));
    assert.equal(grade(session,2).attempt.score,6);
    const first = publicSession(session,2);
    assert.equal(first.questions.some(q=>"correctIndex" in q),false);
    assert.deepEqual(first.questions,publicSession(session,3).questions);
  }
  assert.deepEqual(questions,original);
  assert.deepEqual(begin({duration:1},questions,"s","a",1).questions.map(q=>q.id),questions.map(q=>q.id));
});
test("CSV supports commas, quoted newlines, doubled quotes and answer letters",()=>{
  const [q]=questionsFromRows(csv('Question,A,B,C,D,Answer,Explanation\r\n"Hello, ""teacher""",Yes,No,,,B,"A\nB"'));
  assert.equal(q.questionText,'Hello, "teacher"');
  assert.equal(q.explanation,"A\nB");
  assert.equal(q.correctIndex,1);
  assert.equal(questionsFromRows(template)[0].correctIndex,2);
});
test("bad headers, invalid choices, oversized imports and bad quotes stop import",()=>{
  assert.throws(()=>questionsFromRows([[],template[1]]));
  assert.throws(()=>questionsFromRows([template[0],["X","a","b","","","C"]]));
  assert.throws(()=>questionsFromRows([template[0],...Array(101).fill(template[1])]));
  assert.throws(()=>csv('"unfinished'));
});
test("Excel export uses literal text, escaped names and numeric scores",async()=>{
  const rows=reportRows([{name:"=1+1 & <A>",title:"Quiz",score:1,total:2}],()=>"Now");
  const files=await unzip(await workbook(rows).arrayBuffer());
  const xml=files.get("xl/worksheets/sheet1.xml");
  assert.match(xml,/=1\+1 &amp; &lt;A&gt;/);
  assert.ok(!xml.includes("<f>"));
  assert.match(xml,/<v>1<\/v>/);
  assert.equal(rows[1][5],"50%");
});
test("PDF cross-reference points to correct objects on multiple pages",async()=>{
  const text=await pdfPages([new Blob(["jpeg1"]),new Blob(["jpeg2"])]).text();
  assert.match(text,/\/Count 2/);
  const start=Number(text.split("startxref\n")[1].split("\n")[0]);
  assert.equal(text.slice(start,start+4),"xref");
  text.slice(start).split("\n").slice(3,11).forEach((line,i)=>{
    assert.equal(text.slice(Number(line.slice(0,10))).startsWith((i+1)+" 0 obj"),true);
  });
});
