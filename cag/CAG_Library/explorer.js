const report=S[stateKey], original=stateKey==='cg', assets=assetBase+stateKey+'/';
const reportPDF=(original?'':'../')+report.file;
const [N,X]=original?window.cgRecords:[reportNodes,window.extractions.map((entry,index)=>{
  const [node,related]=placements[index];
  const diagram=stateKey==='od'&&entry.label==='Appendix 1.2';
  const kind=diagram?'Diagram':entry.label.startsWith('Map ')?'Map':entry.label.startsWith('Chart ')?'Chart':/^(Exhibit|Figure) /.test(entry.label)?'Figure':'Table';
  const chapter=(related||node).match(/^A?(\d+)/)?.[1]||'';
  return {...entry,id:'exhibit-'+(index+1),place:entry.region,node,topic:related||node,chapter,kind,
    end:Math.max(...entry.pages),omit:entry.files.length?'':entry.note};
})];
const hasData=x=>Boolean(x&&(x.cells||x.figRows||x.files?.length));
const figureData=x=>x.kind!=='Table'&&hasData(x);
window.csvPreview={};
let panel=0;
const loading=new Map();

const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pic=p=>assets+'pages/'+p+'.webp';
const child=new Map(),lookup=new Map(X.map(x=>[x.id,x]));
for(const [k,v] of Object.entries(N)){if(!child.has(v.parent))child.set(v.parent,[]);child.get(v.parent).push(k)}
for(const a of child.values())a.sort((a,b)=>N[a].p-N[b].p);
const kids=i=>child.get(i)||[],path=i=>{const a=[];while(i){a.unshift(i);i=N[i].parent}return a},num=i=>/^\d/.test(i)?i:i.startsWith('A')?i.slice(1):'',label=i=>N[i].k==='Chapter'?'Chapter '+i:N[i].k==='Appendix'?'Appendix '+num(i):N[i].t;
const openBranches=new Set(),filters={query:'',place:'',kind:'',chapter:'',geo:'',data:''};
let topic='root',mode='tree',focusId='root',record=null,pg=1,start=1,end=report.num,display='page',zoom=false,treeScroll=0;
function changeMode(m){mode=m;location.hash=m==='index'?'index':'tree/'+topic;draw();$('.doc').scrollTop=0}
function selectTopic(i){if(!N[i])return;topic=i;focusId=i;path(i).forEach(k=>openBranches.add(k));$('#topicSearch').value='';$('.layout').classList.remove('drawer');changeMode('tree');const b=[...document.querySelectorAll('.tr')].find(b=>b.dataset.topic===i);b?.scrollIntoView({block:'nearest'})}
function fromHash(){const val=location.hash.slice(1);if(val==='index'||val==='data'||val.startsWith('data/')){mode='index';if(val.startsWith('data/'))filters.query=decodeURIComponent(val.slice(5))}
else if(val.startsWith(stateKey+'/p/')){mode='tree';draw();reader(null,Math.min(report.num,Math.max(1,parseInt(val.split('/')[2])||1)));return}else{const i=val.replace(/^tree\//,'');mode='tree';topic=N[i]?i:'root';path(topic).slice(0,-1).forEach(k=>openBranches.add(k));focusId=topic}draw()}
function treeItem(i,depth){let active=i===topic,has=kids(i).length>0,expanded=openBranches.has(i),t=N[i].t;return '<div role="none"><button class="tr '+(active?'active':'')+'" role="treeitem" aria-level="'+depth+'" aria-selected="'+active+'" '+(has?'aria-expanded="'+expanded+'"':'')+' tabindex="'+(i===focusId?0:-1)+'" data-topic="'+i+'"><span class="caret" data-caret="'+i+'">'+(has?(expanded?'▾':'▸'):'·')+'</span>'+(num(i)?'<code>'+esc(num(i))+'</code>':'')+'<span class="txt">'+esc(t)+'</span></button>'+(has&&expanded?'<div role="group" class="branch">'+kids(i).map(k=>treeItem(k,depth+1)).join('')+'</div>':'')+'</div>'}
function outline(){let side=$('#outline'),q=$('#topicSearch').value.toLowerCase().trim();$('#sideTitle').textContent=mode==='tree'?'Report outline':'Report collection';$('#topicSearch').classList.toggle('hide',mode!=='tree');$('#collapse').classList.toggle('hide',mode!=='tree');if(mode==='index'){side.innerHTML=['','Main report','Appendix'].map((v,i)=>'<button class="sidefilter '+(filters.place===v?'on':'')+'" data-place="'+v+'">'+['All exhibits','Main report','Appendices'][i]+'<span>'+X.filter(x=>!v||x.place===v).length+'</span></button>').join('');return}
if(q){const hits=Object.keys(N).filter(k=>(k+' '+N[k].t).toLowerCase().includes(q));side.innerHTML=hits.map(k=>'<button class="topicHit" data-topic="'+k+'">'+esc(N[k].t)+'<small class="minor">'+esc(path(k).slice(1,-1).map(label).join(' › '))+' '+esc(num(k))+'</small></button>').join('')||'<p>No matching topics.</p>';return}
side.innerHTML='<div role="tree" aria-label="Report outline">'+treeItem('root',1)+'</div>'}
function toggle(i){if(openBranches.has(i))openBranches.delete(i);else openBranches.add(i);focusId=i;outline();const el=$('.tr[data-topic="'+i+'"]');el?.focus({preventScroll:true})}
function linked(x,i){return i==='root'||(i==='app'?x.place==='Appendix':x.node===i||path(x.topic).includes(i))}
function group(title,rows){return rows.length?'<div class="sectiontop"><h2>'+esc(title)+'</h2><span class="note">'+rows.length+'</span></div><div class="list">'+rows.join('')+'</div>':''}
function item(i){let n=N[i];return '<button class="item" data-topic="'+i+'"><span class="numb">'+esc(num(i)||'·')+'</span><span class="nm">'+esc(n.t)+'</span><span class="arrow">›</span></button>'}
function row(x){return '<button class="elrow" data-record="'+x.id+'"><span class="id">'+esc(x.label)+'</span><span class="nm">'+esc(x.title)+'<small class="minor">'+esc(x.place)+' · '+esc(N[x.topic].t)+(figureData(x)?' · Figure CSV':'')+'</small></span><span class="chip '+(x.kind!=='Table'?'fig':'')+'">'+esc(x.kind)+'</span><span class="pg">p. '+x.p+'</span></button>'}
function treePage(){let n=N[topic],ch=kids(topic),related=X.filter(x=>linked(x,topic)),root=topic==='root';
let crumb='<nav class="crumb" aria-label="Breadcrumb">'+path(topic).map((k,j,a)=>j<a.length-1?'<button data-topic="'+k+'">'+esc(label(k))+'</button> ›':esc(label(k))).join(' ')+'</nav>';
if(root)return crumb+'<div class="hero"><div><small class="caps">Government of '+esc(report.name)+' · '+esc(report.report)+'</small><h1>Public health in '+esc(report.name)+'</h1><p>'+esc(original?report.title+', for the year ended March 2022.':report.title)+'</p></div><img alt="Cover of the audit report" src="'+pic(1)+'"></div><div class="stats">'+[[X.filter(x=>x.place==='Main report'&&x.kind==='Table').length,'Main-report tables','main'],[X.filter(x=>x.place==='Main report'&&x.kind!=='Table').length,'Main-report figures','fig'],[X.filter(x=>x.place==='Appendix'&&x.kind==='Table').length,'Appendix tables','app']].map(([v,t,k])=>'<button class="stat" data-stat="'+k+'"><b>'+v+'</b>'+t+'</button>').join('')+'</div><div class="actions">'+(original?'<button class="action primary" data-topic="3.8.4">Explore ambulance services →</button>':'<button class="action primary" id="browseIndex">Browse exhibits →</button>')+'<button class="action" data-read="1">Read the report</button>'+(!original?'<a class="action" href="'+assets+'transcriptions.zip" download>Download all CSVs</a><a class="action" href="'+assets+'inventory.csv" download>Inventory CSV</a>':'')+(stateKey==='as'?'<a class="action" href="../CAG_AS_2021_Extraction.xlsx" download>Assam workbook</a>':'')+'</div>'+group('Report contents',ch.map(item));
let title=n.k==='Chapter'?'Chapter '+topic:n.k==='Appendix'?label(topic):num(topic)||n.k;
let contents=group('Inside this section',ch.map(item));
if(topic==='app')contents=group('Appendix exhibits',related.map(row));
else if(n.k==='Appendix'){contents=group('Exhibits',related.map(row))+(n.related?group('Referenced topic',[item(n.related)]):'')}
else{contents+=group('Main-report exhibits',related.filter(x=>x.place==='Main report').map(row))+group('Supporting appendices',related.filter(x=>x.place==='Appendix').map(row))}
return crumb+'<div class="caps">'+esc(title)+'</div><h1>'+esc(n.t)+'</h1><div class="actions"><button class="action primary" data-read="'+(n.start||n.p)+'">Read source page '+(n.start||n.p)+'</button></div>'+contents+(!contents?'<p class="secintro">Read this section in the embedded report reader.</p>':'')}
const options=(arr,v)=>arr.map(([k,l])=>'<option value="'+esc(k)+'" '+(v===k?'selected':'')+'>'+esc(l)+'</option>').join('');
function filterSelect(key,name,list){return '<select data-filter="'+key+'" aria-label="'+name+'">'+options([['',name],...list],filters[key])+'</select>'}
function indexPage(){return '<div class="caps">'+esc(report.name)+' · '+esc(report.report.slice(-4))+'</div><h1>Exhibit index</h1><p class="secintro">Find a table, chart or map across the main report and appendices.</p><input id="query" type="search" class="search" aria-label="Search exhibits" placeholder="Search a subject, exhibit number or source title…" value="'+esc(filters.query)+'"><div class="filters">'+filterSelect('chapter','All chapters',Object.keys(N).filter(k=>N[k].k==='Chapter').map(k=>[k,'Chapter '+k+' · '+N[k].t]))+filterSelect('kind','All exhibit types',[...new Set(['Table','Figure',...X.map(x=>x.kind)])].map(k=>[k,k==='Figure'?'All figures':k]))+filterSelect('place','All locations',['Main report','Appendix'].map(k=>[k,k]))+(original?filterSelect('geo','All coverage labels',['District','State','Facilities','Audit sample','Unspecified'].map(k=>[k,k])):'')+filterSelect('data','All data formats',[['csv','Table + CSV'],['figcsv','Figure + CSV'],['image','Figure without CSV']])+'<button id="reset" class="small">Clear filters</button></div><div id="results"></div>'}
function indexResults(){let q=filters.query.trim().toLowerCase(),a=X.filter(x=>(!filters.place||filters.place===x.place)&&(!filters.kind||(filters.kind==='Figure'?x.kind!=='Table':filters.kind===x.kind))&&(!filters.chapter||x.chapter===filters.chapter)&&(!filters.geo||x.geo===filters.geo)&&(!filters.data||(filters.data==='csv'&&x.kind==='Table'&&hasData(x))||(filters.data==='figcsv'&&figureData(x))||(filters.data==='image'&&!!x.omit))&&(!q||[x.id,x.label,x.title,...path(x.topic).map(k=>N[k].t),x.topic].join(' ').toLowerCase().includes(q)));$('#results').innerHTML='<p class="note" aria-live="polite">'+a.length+' of '+X.length+' exhibits · PDF page order</p>'+(a.length?'<div class="list">'+a.map(row).join('')+'</div>':'<p class="empty">No matching exhibits. Clear a filter or try another term.</p>')+(original?'<p class="note">Coverage labels describe identifiable scope in the caption. Check the source before combining districts, facilities or audit samples.</p>':'')}
function draw(){for(const [k,id] of [['tree','#treeTab'],['index','#indexTab']]){$(id).classList.toggle('on',mode===k);$(id).setAttribute('aria-current',mode===k?'page':'false')}outline();$('#content').innerHTML=mode==='tree'?treePage():indexPage();if(mode==='index')indexResults()}
function rawPDF(){return reportPDF}
function grid(x){if(x.figRows){return [x.figRows.map((row,i)=>row.map((v,c)=>[c,1,1,i?'Body':'Header',v])),x.figRows[0].length]}let r=[],width=0;for(let [row,col,rs,cs,role,s] of x.cells){(r[row]??=[]).push([col,rs,cs,role,s]);width=Math.max(width,col+cs)}return [r,width]}
function table(x){let [rows,w]=grid(x);return '<div class="sheet" tabindex="0" aria-label="Scrollable source table"><table><tbody>'+rows.map(r=>'<tr>'+r.sort((a,b)=>a[0]-b[0]).map(([c,rs,cs,role,s])=>{let tag=role==='Header'?'th':'td';return '<'+tag+' rowspan="'+rs+'" colspan="'+cs+'" class="'+(['Body','Header'].includes(role)?'':'nt')+'">'+esc(s)+'</'+tag+'>'}).join('')+'</tr>').join('')+'</tbody></table></div>'}
function externalTable(x){
  const parts=x.files.length>1?'<label>Table panel <select id="panelChoice">'+x.files.map((name,i)=>'<option value="'+i+'" '+(i===panel?'selected':'')+'>'+esc(name)+' · PDF '+x.filePages[name].join(', ')+'</option>').join('')+'</select></label>':'';
  return parts+'<p class="note">'+esc(x.note)+'</p><div id="externalGrid" aria-live="polite"></div>';
}
function loadPanel(x){
  const name=x.files[panel];
  function render(){
    const target=$('#externalGrid');
    if(!target||record!==x||x.files[panel]!==name)return;
    const graphics=new Map(x.graphics.filter(g=>g[0]===name).map(g=>[g[2]+','+g[3],g[4]]));
    target.innerHTML='<div class="sheet" tabindex="0"><table>'+window.csvPreview[name].map((row,i)=>'<tr>'+row.map((v,j)=>{
      const tag=i===0?'th':'td',img=graphics.get((i+1)+','+(j+1));
      return '<'+tag+'>'+esc(v)+(img?'<img src="'+assets+esc(img)+'" alt="Graphic from source cell">':'')+'</'+tag+'>';
    }).join('')+'</tr>').join('')+'</table></div>';
  }
  if(window.csvPreview[name]){render();return}
  $('#externalGrid').textContent='Loading table…';
  if(!loading.has(name))loading.set(name,new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=assets+'preview/'+name+'.js';
    script.onload=()=>{script.remove();resolve()};script.onerror=()=>{script.remove();loading.delete(name);reject()};document.head.append(script);
  }));
  loading.get(name).then(render,()=>{if(record===x&&x.files[panel]===name&&$('#externalGrid'))$('#externalGrid').textContent='Preview unavailable. Use Download CSV or open the source page.'});
}
function csv(x){if(x.files){const a=document.createElement('a');a.href=assets+'csv/'+x.files[panel];a.download=x.files[panel];a.click();return}
let [rows,w]=grid(x);let data=rows.map(r=>{let a=Array(w).fill('');r.forEach(([c,rs,cs,role,s])=>a[c]=s);return a.map(s=>'"'+s.replaceAll('"','""')+'"').join(',')}).join('\r\n');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+data],{type:'text/csv;charset=utf-8'}));a.download='CG_2024_'+x.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)}
function reader(x,page){record=x;panel=0;start=x?x.p:1;end=x?x.end:report.num;pg=page||start;display=x?.kind==='Table'&&hasData(x)?'table':'page';zoom=false;dialogDraw();if(!$('#detail').open)$('#detail').showModal();$('#detail').scrollTop=0}
function dialogDraw(){let x=record;$('#dkind').textContent=x?x.label+'  /  '+x.place:'Source reader · '+report.num+' pages';$('#dtitle').textContent=x?x.title:report.title;
$('#dactions').innerHTML='<div class="actions">'+(hasData(x)?'<button class="action '+(display==='table'?'tabsel':'')+'" data-display="table">'+(figureData(x)?'Figure data':'Table data')+'</button>':'')+'<button class="action '+(display==='page'?'tabsel':'')+'" data-display="page">Source page'+(end>start?'s':'')+'</button>'+(hasData(x)?'<button class="action" id="csv">Download CSV</button>':'')+(x?'<button class="action" id="inTree">Show topic in tree</button>':'')+'</div>';
$('#dbody').innerHTML=display==='table'?'<p class="note">'+esc(x.id)+' · PDF '+start+(end!==start?'–'+end:'')+(figureData(x)?' · Printed figure labels and values.':' · Blank cells and reported totals follow the source.')+'</p>'+(x.files?externalTable(x):table(x)):(x?.omit?'<p class="note"><b>CSV unavailable.</b> '+esc(x.omit)+'</p>':'')+'<div class="pagebar"><button class="pagebtn" id="prev" '+(pg<=start?'disabled':'')+'>← Previous</button><label>PDF page <input id="pageNum" type="number" min="'+start+'" max="'+end+'" value="'+pg+'"></label><button class="pagebtn" id="next" '+(pg>=end?'disabled':'')+'>Next →</button><button class="pagebtn" id="zoom">'+(zoom?'Fit width':'Zoom in')+'</button><button class="small" id="originalBtn">Original PDF ↗</button></div>'+(x?.panels?.length?'<div class="actions" aria-label="Figure panels">'+x.panels.map(([l,p])=>'<button class="action" data-panel="'+p+'">'+esc(l)+'</button>').join('')+'</div>':'')+'<div class="preview '+(zoom?'zoom':'')+'"><img id="pageImg" alt="Original report, PDF page '+pg+'" src="'+pic(pg)+'"></div>';
if(display==='table'&&x?.files?.length){loadPanel(x)}
if(zoom&&$('#pageImg'))$('#pageImg').style.width='max(150%, 1150px)'}
function pageTo(v){if(!Number.isInteger(v)||v<start||v>end){dialogDraw();return}pg=v;dialogDraw()}
$('#treeTab').onclick=()=>changeMode('tree');$('#indexTab').onclick=()=>changeMode('index');$('#collapse').onclick=()=>{openBranches.clear();openBranches.add('root');focusId='root';outline()};$('#drawer').onclick=()=>$('.layout').classList.add('drawer');$('#shut').onclick=()=>$('.layout').classList.remove('drawer');$('#topicSearch').oninput=outline;$('#close').onclick=()=>$('#detail').close();
document.addEventListener('input',e=>{if(e.target.id==='query'){filters.query=e.target.value;indexResults()}});
document.addEventListener('change',e=>{if(e.target.dataset.filter){filters[e.target.dataset.filter]=e.target.value;indexResults();outline()}if(e.target.id==='panelChoice'){panel=Number(e.target.value);dialogDraw()}if(e.target.id==='pageNum')pageTo(+e.target.value)});
document.addEventListener('click',e=>{let b=e.target.closest('button,[data-caret]');if(!b)return;let d=b.dataset;
if(d.caret!==undefined&&kids(d.caret).length){toggle(d.caret);return}if(d.caret!==undefined){selectTopic(d.caret);return}
if(d.topic){selectTopic(d.topic);return}
if(d.stat){Object.keys(filters).forEach(k=>filters[k]='');filters.place=d.stat==='app'?'Appendix':'Main report';filters.kind=d.stat==='fig'?'Figure':'Table';changeMode('index')}
if(d.place!==undefined){filters.place=d.place;$('.layout').classList.remove('drawer');draw()}
if(d.record)reader(lookup.get(d.record));if(d.read)reader(null,+d.read);if(d.panel)pageTo(+d.panel);
if(d.display){display=d.display;dialogDraw()}
switch(b.id){case 'browseIndex':changeMode('index');break;case 'reset':Object.keys(filters).forEach(k=>filters[k]='');draw();break;case 'csv':csv(record);break;case 'inTree':$('#detail').close();selectTopic(original?record.topic:record.node);break;case 'prev':pageTo(pg-1);break;case 'next':pageTo(pg+1);break;case 'zoom':zoom=!zoom;dialogDraw();break;case 'originalBtn':window.open(rawPDF()+'#page='+pg,'_blank','noopener');break}});
$('#outline').addEventListener('keydown',e=>{const b=e.target.closest('.tr');if(!b)return;const a=[...document.querySelectorAll('.tr')],i=a.indexOf(b),id=b.dataset.topic;let target;
switch(e.key){case 'ArrowDown':target=a[i+1];break;case 'ArrowUp':target=a[i-1];break;case 'Home':target=a[0];break;case 'End':target=a.at(-1);break;case 'ArrowRight':if(kids(id).length){if(!openBranches.has(id))toggle(id);else target=a[i+1]}break;case 'ArrowLeft':if(openBranches.has(id)&&kids(id).length)toggle(id);else target=a.find(el=>el.dataset.topic===N[id].parent);break;default:return}
e.preventDefault();if(target){b.tabIndex=-1;target.tabIndex=0;focusId=target.dataset.topic;target.focus()}});
window.onhashchange=fromHash;openBranches.add('root');fromHash();
