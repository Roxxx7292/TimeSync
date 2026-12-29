// Meeting workflow: local records remain separate from submitted database snapshots.
let editingMeetingId=null;
let autoZoomBusy=false;
const recordKey=()=>`timesync.meetings.v1.${currentUser?.id||'guest'}`;
function readRecords(){try{const records=JSON.parse(localStorage.getItem(recordKey())||'[]');return Array.isArray(records)?records.filter(r=>r&&typeof r.id==='string'&&typeof r.title==='string'&&Number.isFinite(Date.parse(r.starts_at))&&[30,60,90,120].includes(r.duration_minutes)).slice(0,200):[]}catch{return []}}
function writeRecords(records){try{localStorage.setItem(recordKey(),JSON.stringify(records.slice(0,200)));renderRecords();return true}catch{$('meetingValidation').textContent='本機儲存空間不足或不可用，請先下載行事曆備份。';toast('未能儲存至此裝置');return false}}
function safeMeetingUrl(value,zoomOnly=false){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&(!zoomOnly||((u.hostname==='zoom.us'||u.hostname.endsWith('.zoom.us')||u.hostname==='zoom.com'||u.hostname.endsWith('.zoom.com'))&&/^\/(j|my|w)\//.test(u.pathname)))?u.href:null}catch{return null}}
function validateMeeting(){
 $('meetingValidation').textContent='';$('meetingLocation').setCustomValidity('');
 if(!$('calendarForm').reportValidity())return false;
 if(!$('meetingTitle').value.trim()){$('meetingValidation').textContent='請填寫會議名稱。';return false}
 const location=$('meetingLocation').value.trim();
 if($('meetingPlatform').value==='zoom' && !safeMeetingUrl(location,true)){$('meetingValidation').textContent='請貼上有效的 Zoom 加入連結（https://…zoom.us/j/… 或 /my/…），或切換其他會議方式。';return false}
 return true;
}
function collectMeeting(status='draft'){
 return {id:editingMeetingId||crypto.randomUUID(),title:$('meetingTitle').value.trim(),starts_at:new Date(instant(selectedHour)).toISOString(),duration_minutes:Number($('meetingDuration').value),location:$('meetingLocation').value.trim(),notes:$('meetingNotes').value.trim(),platform:$('meetingPlatform').value,status,updated_at:new Date().toISOString(),zones:zones.map(z=>({zone:z.zone,country:z.country||null,displayName:z.displayName||z.city,schedule:z.schedule||null}))};
}
function rememberMeeting(meeting){const records=readRecords(),i=records.findIndex(r=>r.id===meeting.id);if(i>=0)records[i]=meeting;else records.unshift(meeting);if(!writeRecords(records))return false;editingMeetingId=meeting.id;return true}
function formatMeetingDate(ms){return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',dateStyle:'medium',timeStyle:'short'}).format(new Date(ms))}
function renderRecords(){
 const query=$('meetingSearch').value.toLowerCase().trim(),filter=$('meetingFilter').value,records=readRecords().filter(r=>(r.title+' '+(r.notes||'')).toLowerCase().includes(query)).filter(r=>filter==='all'||(filter==='upcoming'?r.status!=='cancelled'&&Date.parse(r.starts_at)>=Date.now():r.status===filter));
 const list=$('meetingRecords');list.replaceChildren();
 if(!records.length){const empty=document.createElement('div');empty.className='empty-meetings';empty.textContent=query?'找不到相符的會議，試試其他關鍵字。':'準備好下一次跨時區協作了嗎？建立會議並儲存草稿，就能在這裡找回。';list.appendChild(empty);return}
 records.forEach(record=>{const row=document.createElement('article');row.className='hub-record';const info=document.createElement('div');const badge=document.createElement('span');badge.className='record-badge';badge.textContent=record.status==='cancelled'?'本機已取消':record.status==='submitted'?'已提交 Supabase':'本機草稿';const title=document.createElement('h3');title.textContent=record.title;const detail=document.createElement('p');detail.textContent=`${formatMeetingDate(record.starts_at)} · 台北時間 · ${record.duration_minutes} 分鐘${record.platform==='zoom'?' · Zoom':''}`;info.append(badge,title,detail);const actions=document.createElement('div');actions.className='record-actions';
 if(record.status!=='cancelled'){if(safeMeetingUrl(record.location)){const join=document.createElement('a');join.href=safeMeetingUrl(record.location);join.target='_blank';join.rel='noopener noreferrer';join.className='outline-btn';join.textContent='開啟會議 ↗';actions.appendChild(join)}const edit=document.createElement('button');edit.className='outline-btn';edit.textContent='查看／編輯';edit.onclick=()=>loadRecord(record);const cancel=document.createElement('button');cancel.className='text-danger';cancel.textContent='取消紀錄';cancel.onclick=()=>{const items=readRecords().map(r=>r.id===record.id?{...r,status:'cancelled'}:r);if(writeRecords(items))toast('本機紀錄已取消；Zoom 與行事曆未變更')};actions.append(edit,cancel)}else{const restore=document.createElement('button');restore.className='outline-btn';restore.textContent='恢復草稿';restore.onclick=()=>writeRecords(readRecords().map(r=>r.id===record.id?{...r,status:'draft'}:r));actions.appendChild(restore)}row.append(info,actions);list.appendChild(row)});
}
function updateCalendarSummary(){$('eventDate').value=selectedDate;$('eventTime').value=`${String(Math.floor(selectedHour)).padStart(2,'0')}:${String(Math.round(selectedHour%1*60)).padStart(2,'0')}`;const p=parts(new Date(instant(selectedHour)),'Asia/Taipei');$('calendarStart').textContent=`${formatDate(selectedDate)} ${p.hour}:${p.minute} (UTC+08:00)`}
function loadRecord(record){editingMeetingId=record.id;applyMeeting(record);const restored=(record.zones||[]).map(saved=>{const z=allLocations.find(z=>z.zone===saved.zone&&(!saved.country||z.country===saved.country));return z?{...z,displayName:saved.displayName,schedule:scheduleValid(saved.schedule)?saved.schedule:undefined}:null}).filter(Boolean);if(restored.length)zones=restored;$('meetingPlatform').value=record.platform||'other';$('meetingValidation').textContent='';$('meetingDialogTitle').textContent='編輯會議資料';render();syncPlatform();$('calendarDialog').showModal()}
function syncPlatform(){$('zoomGuide').hidden=$('meetingPlatform').value!=='zoom';$('meetingLocation').placeholder=$('meetingPlatform').value==='zoom'?'https://us02web.zoom.us/j/…':'https://… 或實體會議地點'}
function startMeeting(){editingMeetingId=null;$('calendarForm').reset();$('meetingDuration').value=$('plannerDuration').value;$('meetingTitle').setCustomValidity('');$('meetingDialogTitle').textContent='建立會議';$('meetingValidation').textContent='';syncPlatform();updateCalendarSummary();$('calendarDialog').showModal()}
function meetingText(meeting){const end=Date.parse(meeting.starts_at)+meeting.duration_minutes*60000;const times=(meeting.zones||[]).map(z=>{const p=parts(new Date(meeting.starts_at),z.zone);return `${z.displayName||z.zone}：${p.year}/${p.month}/${p.day} ${p.hour}:${p.minute}`});return `${meeting.title}\n${formatMeetingDate(meeting.starts_at)} – ${formatMeetingDate(end)}（台北時間）\n${meeting.location}\n${meeting.notes||''}\n\n${times.join('\n')}`}
function meetingCalendar(meeting){const start=Date.parse(meeting.starts_at);const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TimeSync//Meeting Planner//ZH-TW','CALSCALE:GREGORIAN','BEGIN:VEVENT',`UID:${meeting.id}@timesync.local`,`DTSTAMP:${calendarTimestamp(Date.now())}`,`DTSTART:${calendarTimestamp(start)}`,`DTEND:${calendarTimestamp(start+meeting.duration_minutes*60000)}`,`SUMMARY:${escapeCalendarText(meeting.title)}`,`LOCATION:${escapeCalendarText(meeting.location)}`,`DESCRIPTION:${escapeCalendarText(meetingText(meeting))}`];const url=safeMeetingUrl(meeting.location);if(url)lines.push(`URL:${url}`);lines.push('END:VEVENT','END:VCALENDAR');return lines.map(foldCalendarLine).join('\r\n')+'\r\n'}
$('calendarForm').onsubmit=e=>{e.preventDefault();if(!validateMeeting())return;const meeting=collectMeeting();const blob=new Blob([meetingCalendar(meeting)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='timesync-meeting.ics';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已匯出含會議連結的行事曆；尚未發送邀請')};
$('saveDraft').onclick=()=>{if(validateMeeting()&&rememberMeeting(collectMeeting())){$('calendarDialog').close();toast('會議草稿已儲存在此裝置')}};
$('shareMeeting').onclick=async()=>{if(!validateMeeting())return;try{await navigator.clipboard.writeText(meetingText(collectMeeting()));toast('完整會議資訊已複製')}catch{$('meetingValidation').textContent='無法使用剪貼簿，請下載行事曆檔案。'}};
$('calendarBtn').onclick=startMeeting;$('newMeeting').onclick=startMeeting;$('meetingPlatform').onchange=syncPlatform;
$('meetingSearch').oninput=renderRecords;$('meetingFilter').onchange=renderRecords;
$('plannerDuration').onchange=()=>{$('meetingDuration').value=$('plannerDuration').value;render()};
$('meetingDuration').onchange=()=>{$('plannerDuration').value=$('meetingDuration').value;render()};
$('eventDate').onchange=()=>{if($('eventDate').value){selectedDate=$('eventDate').value;render()}};
$('eventTime').onchange=()=>{if($('eventTime').value){const [h,m]=$('eventTime').value.split(':').map(Number);selectedHour=h+m/60;render()}};
$('exactTime').onchange=()=>{const [h,m]=$('exactTime').value.split(':').map(Number);if(Number.isFinite(h)&&Number.isFinite(m)){selectedHour=h+m/60;render()}};
function scoreSlot(hour){const duration=Number($('meetingDuration').value);return zones.filter(z=>{for(let m=0;m<duration;m++)if(!isWorkingAt(z,instant(hour)+m*60000))return false;return true})}
function renderSuggestions(){
 const duration=Number($('meetingDuration').value),options=[];
 for(let h=0;h<24;h+=.5)options.push({h,count:scoreSlot(h).length});
 options.sort((a,b)=>b.count-a.count||Math.abs(a.h-10)-Math.abs(b.h-10));
 const chosen=[];for(const option of options)if(option.count&&chosen.every(item=>Math.abs(item.h-option.h)>=1)){chosen.push(option);if(chosen.length===3)break}
 const list=$('candidateSlots');list.replaceChildren();chosen.forEach(item=>{const button=document.createElement('button');button.type='button';button.className='candidate-slot';const time=document.createElement('strong');time.textContent=`${String(Math.floor(item.h)).padStart(2,'0')}:${item.h%1?'30':'00'}`;const detail=document.createElement('span');detail.textContent=`${item.count}/${zones.length} 全程適合 · ${duration} 分鐘`;button.append(time,detail);button.onclick=()=>{selectedHour=item.h;render()};list.appendChild(button)});
 const count=scoreSlot(selectedHour).length;$('selectionHealth').textContent=`${count}/${zones.length} 全程在工作時間內`;$('selectionHealth').dataset.good=String(count===zones.length);
 $('exactTime').value=`${String(Math.floor(selectedHour)).padStart(2,'0')}:${String(Math.round(selectedHour%1*60)).padStart(2,'0')}`;updateCalendarSummary();
 document.querySelectorAll('.track').forEach(track=>{track.tabIndex=0;track.setAttribute('role','slider');track.setAttribute('aria-label','調整會議開始時間，以台北時間為基準');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','23.5');track.setAttribute('aria-valuenow',String(selectedHour));track.setAttribute('aria-valuetext',$('exactTime').value);track.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();selectedHour=Math.max(0,Math.min(23.5,selectedHour+(e.key==='ArrowRight'?.5:-.5)));render()}}});
}
const basePlannerRender=render;render=function(){basePlannerRender();renderSuggestions();renderRecords()};
const originalCloudSave=$('saveMeeting').onclick;
$('saveMeeting').onclick=async()=>{if(!validateMeeting())return;await originalCloudSave();if($('cloudStatus').textContent.startsWith('會議已儲存')){const meeting=collectMeeting('submitted');if(!rememberMeeting(meeting))$('cloudStatus').textContent+=' 本機紀錄未能保存。';$('dataServiceStatus').textContent='上次提交成功'}};
$('autoZoom').onclick=async()=>{
 if(!TIMESYNC_SUPABASE.zoomEnabled){$('zoomStatus').textContent='需要管理員設定 Zoom 授權與安全後端。請先在 Zoom 建立會議，再貼上加入連結。';return}
 if(autoZoomBusy)return;
 if(!currentUser||!googleClient){$('zoomStatus').textContent='請先登入帳號，再使用企業 Zoom 建立功能。';return}
 const title=$('meetingTitle').value.trim();if(!title){$('zoomStatus').textContent='請先輸入會議名稱。';return}
 autoZoomBusy=true;$('autoZoom').disabled=true;$('zoomStatus').textContent='正在 Zoom 建立會議，請勿重複操作…';
 try{const {data,error}=await googleClient.functions.invoke('create-zoom-meeting',{body:{title,start_time:new Date(instant(selectedHour)).toISOString(),duration:Number($('meetingDuration').value)}});if(error||data?.error)throw new Error(data?.error||'無法確認建立結果，請先到 Zoom 查看，避免重複建立。');if(!safeMeetingUrl(data.join_url,true))throw new Error('Zoom 回傳無效連結，請至 Zoom 查看會議。');$('meetingLocation').value=data.join_url;$('zoomStatus').textContent='Zoom 會議已建立。請儲存資料或匯出行事曆。';}
 catch(error){$('zoomStatus').textContent=error.message}finally{autoZoomBusy=false;$('autoZoom').disabled=false}
};
window.addEventListener('storage',e=>{if(e.key===recordKey())renderRecords()});render();
