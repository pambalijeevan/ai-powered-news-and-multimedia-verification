import {formatTime, humanBytes, percent, scorePercentPair} from './detector-core.js';

const clean = value => String(value ?? 'Not available').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ');
const pair = value => { const p=scorePercentPair(value); return p.ai+' AI / '+p.real+' non-AI'; };
const modelAverage = (frames, i) => frames.reduce((sum,f)=>sum+f.components[i].ai,0)/frames.length;

export function reportFilename(name) {
  return 'VeriFrame_'+String(name ?? 'media').replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,70)+'_report.txt';
}

export function formatReport(report) {
  const {input, assessment:r, model, decisionPolicy:p, frames}=report;
  const video=input.mediaKind==='video', kind=video?'Video':'Image';
  const lines=[
    'VERIFRAME | AI-POWERED NEWS AND MULTIMEDIA VERIFICATION',
    kind.toUpperCase()+' ANALYSIS REPORT',
    '============================================================',
    'Generated: '+clean(report.createdAt),
    'Application version: '+clean(report.version),
    '',
    '1. MEDIA DETAILS',
    'File name: '+clean(input.name),
    'Media type: '+kind+' ('+clean(input.type)+')',
    'File size: '+humanBytes(input.sizeBytes),
    'Dimensions: '+input.width+' × '+input.height+' pixels',
    ...(video?['Duration: '+formatTime(input.durationSeconds)]:[]),
    '',
    '2. ANALYSIS RESULT',
    'Verdict: '+clean(r.label),
    'AI-generated '+(video?'video frame':'image')+' signal: '+scorePercentPair(r.ai).ai,
    'Non-AI '+(video?'video frame':'image')+' signal: '+scorePercentPair(r.ai).real,
    'Why this verdict: '+clean(r.reason),
    '',
    'These percentages are complementary model scores, not a proven',
    'probability of AI authorship or proof of authenticity.',
    '',
    '3. EVIDENCE USED',
    'The detector analyzed RGB pixel data, not the filename or metadata.',
    'Model runtime: '+clean(model.runtime),
    'Models used:'
  ];
  model.members.forEach((m,i)=>{
    lines.push('  - '+clean(m.displayName)+' ('+clean(m.license)+')');
    lines.push('    Average score: '+pair(modelAverage(frames,i)));
  });
  lines.push('', video
    ? 'Video method: the two models score each sampled still frame independently. Each frame score is the equal arithmetic mean of both model signals; the overall score is the mean of all sampled frame scores.'
    : 'Image method: Frontier applies its published bias-adjusted sigmoid to its RGB-pixel model output. One image is analyzed.');
  if(video) {
    lines.push('Frames analyzed: '+frames.length,
      'AI frame score range: '+percent(r.min)+' to '+percent(r.max),
      'Frames with AI score at least '+percent(p.consistentAI)+': '+r.aiLeaning+'/'+frames.length,
      'Frames with AI score at most '+percent(p.consistentReal)+': '+r.realLeaning+'/'+frames.length,
      '', 'ACTUAL SAMPLED FRAMES (combined model scores)');
    frames.forEach(f=>{
      lines.push('  Frame '+f.index+' at '+formatTime(f.timestamp)+': '+pair(f.ai));
      f.components.forEach(c=>lines.push('    '+clean(c.displayName)+': '+pair(c.ai)));
    });
  } else {
    lines.push('Image scan: '+pair(frames[0].ai));
  }
  lines.push('', '4. DECISION AND UNCERTAINTY',
    'Likely AI requires mean AI score at least '+percent(p.strongAI)+
      ', at least '+percent(p.minAgreement)+' of samples with AI score at least '+percent(p.consistentAI)+
      ', and no sample at or below '+percent(p.strongReal)+'.',
    'Likely non-AI requires mean AI score at most '+percent(p.strongReal)+
      ', at least '+percent(p.minAgreement)+' of samples with AI score at most '+percent(p.consistentReal)+
      ', and no sample at or above '+percent(p.strongAI)+'.',
    'Other results are inconclusive. These are the actual app rules, not a percentage guarantee.',
    '', '5. PRIVACY AND LIMITATIONS',
    'Media was processed locally in the browser. This text report contains no media bytes.',
    'The filename is included for your reference; consider removing it before sharing.',
    'Editing, compression, artwork, and unfamiliar AI generators may affect accuracy.',
    ...(video?['Only sampled still frames were analyzed; audio, motion, and temporal manipulation were not assessed.']:
      ['The image classifier does not locate or identify specific artifacts or establish when, where, or how an image was created.']),
    'This report does not verify factual claims or establish media provenance.',
    'Do not use this result alone for consequential decisions.',
    '', 'End of report.', '');
  return lines.join('\n');
}
