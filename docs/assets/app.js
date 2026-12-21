(() => {
  const $ = (id) => document.getElementById(id);
  const aliases = {
    patient_id: ['patient_id','patient id','case_id','case id','subject_id','subject id','record_id','id'],
    age: ['age','age_at_diagnosis','age at diagnosis','age_at_treatment','age at treatment'],
    subtype: ['cancer_subtype','subtype','tumor_subtype','tumour_subtype','breast_cancer_subtype','molecular_subtype','pam50_subtype'],
    hr: ['hr_status','hr status','hormone_receptor_status','hormone receptor status','er_status','estrogen_receptor_status','er','hr'],
    her2: ['her2_status','her2 status','her2','her-2','human_epidermal_growth_factor_receptor_2'],
    treatment: ['treatment_regimen','treatment','therapy','regimen','drug','treatment_name','systemic_therapy'],
    site: ['metastatic_site','metastatic_sites','tumor_site','tumour_site','site_of_metastasis','metastasis_site'],
    tumor_base: ['baseline_tumor_mm','baseline_tumour_mm','baseline_tumor_size','baseline_tumour_size','tumor_size_baseline','tumour_size_baseline','baseline_target_lesion_mm'],
    tumor_follow: ['day99_tumor_mm','day_99_tumor_mm','followup_tumor_mm','follow_up_tumor_mm','tumor_size_day99','tumor_size_followup','tumour_size_followup'],
    pfs_time: ['pfs_time_days_from_day99','pfs_time_days','pfs_days','progression_free_survival_days','time_to_event_days','survival_time_days','duration_days'],
    pfs_event: ['pfs_event','event','progression_event','progression_or_death','event_observed','status_event','progression_status'],
    followup: ['followup_days_from_day99','follow_up_days','followup_days','last_followup_days','follow_up_time_days'],
    ecog: ['ecog','ecog_baseline','performance_status','eastern_cooperative_oncology_group'],
    progression_date: ['progression_date','date_of_progression','progression_dt'],
    death_date: ['death_date','date_of_death','date_death'],
    index_date: ['treatment_start_date','first_treatment_date','index_date','therapy_start_date','start_date'],
    last_date: ['last_followup_date','last_follow_up_date','last_contact_date','last_scan_date']
  };
  const labels = {patient_id:'Patient identifier',age:'Age',subtype:'Cancer subtype',hr:'Hormone receptor status',her2:'HER2 status',treatment:'Treatment regimen',site:'Metastatic site',tumor_base:'Baseline tumor measurement',tumor_follow:'Follow-up tumor measurement',pfs_time:'PFS time',pfs_event:'PFS event indicator',followup:'Follow-up duration',ecog:'ECOG / performance status',progression_date:'Progression date',death_date:'Death date',index_date:'Treatment / index date',last_date:'Last follow-up date'};
  let current = null;
  function norm(s){return String(s??'').trim().toLowerCase().replace(/[\s\-./]+/g,'_').replace(/[^a-z0-9_]/g,'').replace(/_+/g,'_').replace(/^_|_$/g,'')}
  function parseCSV(text){
    const rows=[];let row=[],field='',quoted=false;
    for(let i=0;i<text.length;i++){const c=text[i],n=text[i+1];if(quoted){if(c==='"'&&n==='"'){field+='"';i++}else if(c==='"')quoted=false;else field+=c}else if(c==='"')quoted=true;else if(c===','){row.push(field);field=''}else if(c==='\n'){row.push(field);rows.push(row);row=[];field=''}else if(c!=='\r')field+=c}
    if(field.length||row.length){row.push(field);rows.push(row)}
    if(rows.length<2)throw Error('The CSV must contain a header row and at least one data row.');
    const headers=rows.shift().map((h,i)=>String(h||`column_${i+1}`).trim());
    return rows.filter(r=>r.some(v=>String(v??'').trim()!=='')).map(r=>Object.fromEntries(headers.map((h,i)=>[h,(r[i]??'').trim()])));
  }
  function detect(headers){const byNorm=new Map(headers.map(h=>[norm(h),h]));const found={};for(const [key,names] of Object.entries(aliases)){for(const name of names){const hit=byNorm.get(norm(name));if(hit){found[key]=hit;break}}}return found}
  function numeric(v){if(v===null||v===undefined||String(v).trim()==='')return null;const n=Number(String(v).replace(/,/g,''));return Number.isFinite(n)?n:null}
  function eventValue(v){const s=String(v??'').trim().toLowerCase();if(['1','1.0','yes','y','true','event','progression','progressed','dead','deceased'].includes(s)||/^1\s*[:|_-]/.test(s))return 1;if(['0','0.0','no','n','false','censored','alive','living','no event'].includes(s)||/^0\s*[:|_-]/.test(s))return 0;return null}
  function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  function median(a){if(!a.length)return null;const x=[...a].sort((p,q)=>p-q),m=Math.floor(x.length/2);return x.length%2?x[m]:(x[m-1]+x[m])/2}
  function pct(n,d){return d?`${(100*n/d).toFixed(1)}%`:'—'}
  function analyze(rows,headers,name){const map=detect(headers);const missing={};for(const h of headers)missing[h]=rows.filter(r=>r[h]===''||r[h]===null||r[h]===undefined).length;
    const n=rows.length, nonempty=Object.values(missing).reduce((s,v)=>s+(n-v),0), completeness=headers.length*n?nonempty/(headers.length*n):0;
    const metrics=[['Patient records',n.toLocaleString()],['Variables',headers.length],['Recognized concepts',Object.keys(map).length],['Data completeness',pct(Math.round(completeness*1000),1000)]];
    const insights=[];
    if(map.age){const a=rows.map(r=>numeric(r[map.age])).filter(v=>v!==null);if(a.length)insights.push({title:'Median age',value:`${median(a).toFixed(1)} years`,detail:`Available for ${a.length} of ${n} records.`})}
    if(map.subtype){const counts=countBy(rows,map.subtype);const top=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];if(top)insights.push({title:'Most represented subtype',value:top[0],detail:`${top[1]} records · ${pct(top[1],n)} of cohort.`})}
    if(map.hr){const pos=rows.filter(r=>isPositive(r[map.hr])).length;const valid=rows.filter(r=>String(r[map.hr]??'').trim()).length;if(valid)insights.push({title:'HR positive',value:pct(pos,valid),detail:`${pos} positive records among ${valid} reported results.`})}
    if(map.her2){const pos=rows.filter(r=>isPositive(r[map.her2])).length;const valid=rows.filter(r=>String(r[map.her2]??'').trim()).length;if(valid)insights.push({title:'HER2 positive',value:pct(pos,valid),detail:`${pos} positive records among ${valid} reported results.`})}
    if(map.treatment){const counts=countBy(rows,map.treatment);const top=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0];if(top)insights.push({title:'Most common treatment',value:top[0],detail:`${top[1]} records with this recorded regimen.`})}
    if(map.tumor_base&&map.tumor_follow){let changes=[];rows.forEach(r=>{const a=numeric(r[map.tumor_base]),b=numeric(r[map.tumor_follow]);if(a!==null&&b!==null&&a!==0)changes.push((b-a)/a*100)});if(changes.length){const m=median(changes);insights.push({title:'Median tumor measurement change',value:`${m>0?'+':''}${m.toFixed(1)}%`,detail:`Paired measurements available for ${changes.length} records; this is not a RECIST response classification.`})}}
    const survival=makeSurvival(rows,map);
    const groupField=map.subtype||map.treatment||map.site||map.her2||map.hr;
    const groups=groupField?countBy(rows,groupField):null;
    const warnings=[];if(!map.patient_id)warnings.push('No patient identifier was detected. Record counts are used; duplicate-patient records cannot be identified.');if(!survival)warnings.push('PFS analysis is unavailable. Provide a valid PFS duration plus event indicator, or suitable index, progression/death and last-follow-up dates.');if(!map.age&&!map.subtype&&!map.treatment)warnings.push('Few standard clinical concepts were recognized. Review column names or use more descriptive headers to enable additional analyses.');
    return {name,rows,headers,map,missing,metrics,insights,survival,groups,groupField,warnings};
  }
  function isPositive(v){return /^(positive|pos|yes|y|1|true)$/i.test(String(v??'').trim())}
  function countBy(rows,col){const out={};rows.forEach(r=>{const v=String(r[col]??'').trim();if(v)out[v]=(out[v]||0)+1});return out}
  function makeSurvival(rows,map){let data=[];if(map.pfs_time&&map.pfs_event){rows.forEach(r=>{const t=numeric(r[map.pfs_time]),e=eventValue(r[map.pfs_event]);if(t!==null&&t>=0&&e!==null)data.push({t,e})})}
    else if(map.index_date&&(map.progression_date||map.death_date)&&map.last_date){rows.forEach(r=>{const start=Date.parse(r[map.index_date]);if(!Number.isFinite(start))return;const dates=[map.progression_date,map.death_date].filter(k=>map[k]).map(k=>Date.parse(r[map[k]])).filter(Number.isFinite);const last=Date.parse(r[map.last_date]);if(!Number.isFinite(last))return;const eventDate=dates.filter(d=>d>=start).sort((a,b)=>a-b)[0];const end=eventDate||last;if(end<start)return;data.push({t:(end-start)/86400000,e:eventDate?1:0})})}
    if(data.length<5)return null;const eventCount=data.reduce((s,d)=>s+d.e,0);if(!eventCount)return {data,steps:[{t:0,s:1}],events:0,median:null};
    const times=[...new Set(data.filter(d=>d.e).map(d=>d.t))].sort((a,b)=>a-b);let surv=1,steps=[{t:0,s:1}],medianTime=null;for(const t of times){const atRisk=data.filter(d=>d.t>=t).length,events=data.filter(d=>d.t===t&&d.e).length;if(atRisk)surv*=1-events/atRisk;steps.push({t,s:surv});if(medianTime===null&&surv<=.5)medianTime=t}
    return {data,steps,events:eventCount,median:medianTime};
  }
  function render(result){current=result;$('uploadError').hidden=true;$('dataSummary').hidden=false;$('insights').hidden=false;$('datasetName').textContent=result.name;$('datasetDescription').textContent=`${result.rows.length.toLocaleString()} records · ${result.headers.length} columns`;
    $('datasetMetrics').innerHTML=result.metrics.map(([l,v])=>`<div class="metric"><strong>${esc(v)}</strong><span>${esc(l)}</span></div>`).join('');
    const mapped=Object.entries(result.map);$('mappingList').innerHTML=mapped.length?mapped.map(([k,v])=>`<span class="mapping-chip"><b>${esc(labels[k]||k)}</b> · ${esc(v)}</span>`).join(''):'<span class="muted">No standard clinical columns recognized yet.</span>';
    const total=result.rows.length*result.headers.length,miss=Object.values(result.missing).reduce((a,b)=>a+b,0);$('qualityLine').textContent=`${pct(total-miss,total)} of cells populated · ${Object.values(result.missing).filter(v=>v>0).length} columns contain missing values.`;
    $('insightIntro').textContent=`${result.name}: ${result.rows.length.toLocaleString()} records analyzed. The available analyses depend on the columns detected.`;
    $('insightGrid').innerHTML=result.insights.length?result.insights.map(x=>`<article class="insight-card"><span class="kicker">${esc(x.title.toUpperCase())}</span><strong>${esc(x.value)}</strong><p>${esc(x.detail)}</p></article>`).join(''):'<article class="insight-card"><span class="kicker">NO SUMMARY METRICS YET</span><strong>More data needed</strong><p>Add recognized demographic or clinical columns to generate cohort summaries.</p></article>';
    $('survivalBlock').hidden=!result.survival;if(result.survival){drawKM(result.survival);$('survivalFoot').textContent=`${result.survival.data.length} records included · ${result.survival.events} observed events · ${result.survival.median===null?'Median PFS not reached':`Median observed PFS: ${result.survival.median.toFixed(0)} days`}. Estimates are descriptive and depend on the supplied event definitions.`}
    $('subgroupBlock').hidden=!result.groups||!Object.keys(result.groups).length;if(! $('subgroupBlock').hidden){$('subgroupTitle').textContent=`Distribution by ${labels[Object.keys(result.map).find(k=>result.map[k]===result.groupField)]||'clinical category'}`;$('subgroupDescription').textContent=`Records with a reported value for ${result.groupField}.`;renderBars(result.groups)}
    renderMissingness(result);$('analysisNotice').textContent=(result.warnings.length?result.warnings.join(' '):'Analyses were generated from recognized columns. Results are descriptive and should be interpreted in the context of data provenance, completeness and study design.')+' This tool does not establish treatment effectiveness or generate clinically validated individual prognoses.';
    $('insights').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function renderBars(groups){const sorted=Object.entries(groups).sort((a,b)=>b[1]-a[1]).slice(0,12),max=Math.max(...sorted.map(x=>x[1]),1);$('subgroupChart').innerHTML=sorted.map(([k,v])=>`<div class="bar-row"><span title="${esc(k)}">${esc(k.length>24?k.slice(0,22)+'…':k)}</span><div class="bar-track"><div class="bar-fill" style="width:${v/max*100}%"></div></div><span class="bar-value">${v}</span></div>`).join('')}
  function renderMissingness(r){const selected=r.headers.map(h=>[h,r.missing[h]]).sort((a,b)=>b[1]-a[1]).slice(0,12);$('missingness').innerHTML=selected.map(([h,m])=>`<div class="missing-item"><strong>${esc(h)}</strong><span>${m} missing · ${pct(r.rows.length-m,r.rows.length)} complete</span></div>`).join('')}
  function drawKM(surv){const canvas=$('kmChart'),ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const pad={l:70,r:25,t:20,b:55},pw=w-pad.l-pad.r,ph=h-pad.t-pad.b;const maxT=Math.max(...surv.data.map(d=>d.t),1);ctx.strokeStyle='#e4ece8';ctx.lineWidth=1;ctx.font='13px DM Sans';ctx.fillStyle='#748583';ctx.textAlign='right';for(let i=0;i<=5;i++){const y=pad.t+ph*i/5;ctx.beginPath();ctx.moveTo(pad.l,y);ctx.lineTo(w-pad.r,y);ctx.stroke();ctx.fillText((1-i/5).toFixed(1),pad.l-12,y+4)}ctx.textAlign='center';for(let i=0;i<=5;i++){const x=pad.l+pw*i/5;ctx.fillText(`${Math.round(maxT*i/5)}`,x,h-pad.b+24)}ctx.fillStyle='#526966';ctx.fillText('Days from supplied time origin',pad.l+pw/2,h-8);ctx.save();ctx.translate(18,pad.t+ph/2);ctx.rotate(-Math.PI/2);ctx.fillText('Progression-free probability',0,0);ctx.restore();ctx.strokeStyle='#176c65';ctx.lineWidth=3;ctx.beginPath();let prev={t:0,s:1};ctx.moveTo(pad.l,pad.t);for(const p of surv.steps.slice(1)){ctx.lineTo(pad.l+prev.t/maxT*pw,pad.t+(1-prev.s)*ph);ctx.lineTo(pad.l+p.t/maxT*pw,pad.t+(1-prev.s)*ph);ctx.lineTo(pad.l+p.t/maxT*pw,pad.t+(1-p.s)*ph);prev=p}ctx.lineTo(pad.l+pw,pad.t+(1-prev.s)*ph);ctx.stroke();ctx.fillStyle='#176c65';ctx.fillRect(w-pad.r-150,pad.t+4,10,3);ctx.fillStyle='#526966';ctx.textAlign='left';ctx.font='11px DM Sans';ctx.fillText('Kaplan–Meier estimate',w-pad.r-134,pad.t+9)}
  function showError(msg){$('uploadError').textContent=msg;$('uploadError').hidden=false}
  async function loadFile(file){if(!file)return;if(!/\.csv$/i.test(file.name)&&file.type!=='text/csv'){showError('Please upload a CSV file.');return}if(file.size>25*1024*1024){showError('This file exceeds the 25 MB recommended upload limit.');return}try{const text=await file.text();const rows=parseCSV(text);if(!rows.length)throw Error('No data records were found.');render(analyze(rows,Object.keys(rows[0]),file.name))}catch(e){showError(e.message||'Unable to read this CSV file.')}}
  $('fileInput').addEventListener('change',e=>loadFile(e.target.files[0]));$('loadDemo').addEventListener('click',async()=>{try{const res=await fetch('data/demo_cohort.csv');if(!res.ok)throw Error('Demo data could not be loaded.');const rows=parseCSV(await res.text());render(analyze(rows,Object.keys(rows[0]),'Illustrative metastatic breast cancer cohort'))}catch(e){showError(e.message)}});$('clearData').addEventListener('click',()=>{current=null;$('fileInput').value='';$('dataSummary').hidden=true;$('insights').hidden=true;$('uploadError').hidden=true;document.querySelector('#workspace').scrollIntoView({behavior:'smooth'})});const dz=$('dropZone');['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('dragover')}));['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('dragover')}));dz.addEventListener('drop',e=>loadFile(e.dataTransfer.files[0]));
})();
