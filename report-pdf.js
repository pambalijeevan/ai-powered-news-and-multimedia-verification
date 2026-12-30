import {formatReport} from './report-text.js';

// A small self-contained PDF writer. Standard PDF fonts require no downloaded
// assets or runtime dependencies. Fixed-width text keeps long reports printable.
const W=595, H=842, M=45, FONT=10.5, LEADING=14, TOP=780, ROWS=50, COLS=80;
const ascii = text => Array.from(String(text).normalize('NFC'), ch => {
  const n=ch.codePointAt(0);
  if(n>=32 && n<=126) return ch;
  if(ch==='×') return 'x';
  if(ch==='–'||ch==='—'||ch==='−') return '-';
  if(ch==='’'||ch==='‘') return "'";
  if(ch==='“'||ch==='”') return '"';
  if(ch==='…') return '...';
  // Keep unsupported filename characters identifiable rather than silently
  // omitting them. The complete original name is also in PDF metadata.
  return '[U+'+n.toString(16).toUpperCase().padStart(4,'0')+']';
}).join('');
const escapePDF = text => text.replace(/([\\()])/g,'\\$1');
const literal = text => '('+escapePDF(ascii(text))+')';
const utf16hex = text => 'FEFF'+Array.from({length:String(text).length},(_,i)=>String(text).charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase();

function wrapLine(input) {
  const line=ascii(input);
  if(!line) return [''];
  if(line.length<=COLS) return [line];
  const indent=line.match(/^ */)[0].slice(0,8), out=[];
  let remaining=line;
  while(remaining.length>COLS) {
    let at=remaining.lastIndexOf(' ',COLS);
    if(at<=indent.length)at=COLS;
    out.push(remaining.slice(0,at).trimEnd());
    remaining=indent+remaining.slice(at).trimStart();
  }
  out.push(remaining);return out;
}
function isHeading(line) {
  return /^(VERIFRAME \||(?:IMAGE|VIDEO) ANALYSIS REPORT$|[1-5]\. |ACTUAL SAMPLED FRAMES)/.test(line);
}
function pagesFor(text) {
  const pages=[];let page=[];
  for(const raw of text.split('\n')) {
    const parts=wrapLine(raw);
    if(isHeading(raw)&&page.length>ROWS-3) { pages.push(page);page=[]; }
    for(const [i,line] of parts.entries()){
      if(page.length===ROWS){pages.push(page);page=[];}
      page.push({line,bold:isHeading(raw)&&i===0});
    }
  }
  if(page.length)pages.push(page);
  return pages;
}

export function pdfReportFilename(name) {
  return 'VeriFrame_'+String(name??'media').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,70)+'_report.pdf';
}
export function createReportPDF(report) {
  const reportText=formatReport(report).replace('This text report contains no media bytes.', 'This PDF report contains no media bytes.');
  const pages=pagesFor(reportText);
  const objects=[null];
  const add=s=>(objects.push(s),objects.length-1);
  const catalog=add(''),pageTree=add('');
  const normal=add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  const bold=add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>');
  const ids=[];
  pages.forEach((lines,i)=>{
    const commands=['0 g','0 G','0.5 w',M+' 797 m '+(W-M)+' 797 l S',
      'BT /F2 9 Tf 1 0 0 1 '+M+' 807 Tm '+literal('VERIFRAME | MEDIA ASSESSMENT')+' Tj ET'];
    lines.forEach(({line,bold},j)=>{
      if(line)commands.push('BT /'+(bold?'F2':'F1')+' '+FONT+' Tf 1 0 0 1 '+M+' '+(TOP-j*LEADING)+' Tm '+literal(line)+' Tj ET');
    });
    commands.push(M+' 55 m '+(W-M)+' 55 l S','BT /F1 9 Tf 1 0 0 1 '+M+' 40 Tm '+literal('Model signals, not proof of provenance')+' Tj ET',
      'BT /F1 9 Tf 1 0 0 1 '+(W-M-88)+' 40 Tm '+literal('Page '+(i+1)+' of '+pages.length)+' Tj ET');
    const stream=commands.join('\n')+'\n';
    const contents=add('<< /Length '+stream.length+' >>\nstream\n'+stream+'endstream');
    ids.push(add('<< /Type /Page /Parent '+pageTree+' 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 '+normal+' 0 R /F2 '+bold+' 0 R >> >> /Contents '+contents+' 0 R >>'));
  });
  objects[catalog]='<< /Type /Catalog /Pages '+pageTree+' 0 R >>';
  objects[pageTree]='<< /Type /Pages /Count '+ids.length+' /Kids ['+ids.map(id=>id+' 0 R').join(' ')+'] >>';
  const info=add('<< /Title '+literal('VeriFrame '+(report.input.mediaKind==='video'?'Video':'Image')+' Analysis Report')+' /Author '+literal('VeriFrame')+' /Subject <'+utf16hex(String(report.input.name??'media'))+'> >>');
  let doc='%PDF-1.4\n',offsets=[0];
  for(let i=1;i<objects.length;i++){
    offsets.push(doc.length);doc+=i+' 0 obj\n'+objects[i]+'\nendobj\n';
  }
  const xref=doc.length;
  doc+='xref\n0 '+objects.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+
    'trailer\n<< /Size '+objects.length+' /Root '+catalog+' 0 R /Info '+info+' 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return new TextEncoder().encode(doc);
}
