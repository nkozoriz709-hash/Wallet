const $=id=>document.getElementById(id);
let RENT=3800000;
const RENT_KEY="rent",KU="Коммунальные услуги";
const CATS={out:["Продукты","Транспорт","Кафе","Здоровье","Одежда","Развлечения","Учёба","Подписки","Долг","Подарок","Другое"],in:["Зарплата","Подработка","Стипендия","Подарок","Другое"]};
const fmt=k=>(k/100).toLocaleString("ru-RU",{maximumFractionDigits:2})+" ₽";
const pad=n=>String(n).padStart(2,"0");
const now=new Date();
const today=now.getFullYear()+"-"+pad(now.getMonth()+1)+"-"+pad(now.getDate());
let ops=[],type="out",month=new Date(now.getFullYear(),now.getMonth(),1),store=null,downloads=null;

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const say=t=>$("msg").textContent=t;
const key=()=>month.getFullYear()+"-"+pad(month.getMonth()+1);

function loadRent(){
  try{
    const r=JSON.parse(localStorage.getItem(RENT_KEY));
    if(r>0)RENT=r;
  }catch(x){}
}

function setType(t){
  type=t;
  document.querySelectorAll("#type button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===t));
  $("cat").replaceChildren(...CATS[t].map(c=>el("option",c)));
}

function render(){
  $("month").textContent=month.toLocaleDateString("ru-RU",{month:"long",year:"numeric"});
  const m=ops.filter(o=>o.date.startsWith(key())).sort((a,b)=>b.date.localeCompare(a.date)||b.at-a.at);
  const sum=t=>m.filter(o=>o.type===t).reduce((s,o)=>s+o.sum,0);
  const i=sum("in"),e=sum("out"),s=sum("save"),rent=m.length?RENT:0,left=i-rent-e-s;
  const rest=i-rent-e;                       // остаток до накоплений
  const goal=rest>0?Math.round(rest*0.3):0;  // 30% от оставшейся суммы
  $("sumIn").textContent=fmt(i);$("sumOut").textContent=fmt(e+rent);
  $("balance").textContent=fmt(left);$("balance").className=left<0?"out":"";
  $("rentSum").textContent=fmt(RENT);
  $("kuSum").textContent=fmt(m.filter(o=>o.cat===KU).reduce((a,o)=>a+o.sum,0));
  $("saved").textContent=fmt(goal);
  $("goal").textContent=!i?"Добавьте доход, и здесь появится расчёт.":rest<=0?"После квартплаты и расходов откладывать не из чего.":fmt(i)+" − "+fmt(rent)+" − "+fmt(e)+" = "+fmt(rest)+"\n30% от "+fmt(rest)+" = "+fmt(goal)+"\nУже отложено: "+fmt(s)+(s<goal?", осталось "+fmt(goal-s):", цель выполнена");
  
  const by={};
  m.filter(o=>o.type==="out").forEach(o=>by[o.cat]=(by[o.cat]||0)+o.sum);
  $("cats").replaceChildren(...Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([c,s])=>{
    const li=el("li"),r=el("div",null,"row"),bar=el("div",null,"bar");
    r.append(el("span",c),el("b",fmt(s)+" · "+Math.round(s/e*100)+"%"));
    bar.style.width=(s/e*100)+"%";li.append(r,bar);return li;
  }));
  if(!e)$("cats").append(el("li","В этом месяце расходов пока нет.","mute"));

  $("list").replaceChildren(...m.map(o=>{
    const li=el("li"),r=el("div",null,"row"),left=el("div"),right=el("div",null,"row"),del=el("button","Удалить");
    left.append(el("div",o.cat),el("div",o.date.split("-").reverse().join(".")+(o.note?", "+o.note:""),"mute"));
    del.onclick=async()=>{
      if(del.textContent!=="Точно?"){del.textContent="Точно?";setTimeout(()=>del.textContent="Удалить",3000);return}
      try{await store.remove(o.id)}catch(x){say("Не удалось удалить. Попробуйте ещё раз.")}
    };
    right.append(el("b",(o.type==="in"?"+":"−")+fmt(o.sum),o.type==="save"?"in":o.type),del);
    r.append(left,right);li.append(r);return li;
  }));
  if(!m.length)$("list").append(el("li","Записей нет. Добавьте первую операцию в форме выше.","mute"));
}

function ready(text){$("add").disabled=false;say(text)}

function useLocal(){
  try{ops=JSON.parse(localStorage.getItem("ops"))||[]}catch(x){ops=[]}
  const save=next=>{ops=next;try{localStorage.setItem("ops",JSON.stringify(ops))}catch(x){say("Браузер не сохраняет данные: записи пропадут после закрытия.")}render()};
  store={add:async(id,o)=>save([...ops,{...o,id}]),remove:async id=>save(ops.filter(o=>o.id!==id))};
  ready("Записи хранятся только в этом браузере.");render();
}

async function init(){
  let db=null,uid=null;
  try{
    downloads=await window.claude?.use("downloads");
    db=await window.claude?.use("db");
    const user=await window.claude?.use("user");
    uid=user?await user.id():null;
  }catch(x){}
  if(!db||!uid)return useLocal();
  const col=db.collection("data/users/"+uid);
  store={add:(id,o)=>col.doc(id).set(o),remove:id=>col.doc(id).delete()};
  col.orderBy("date","desc").limit(1000).onSnapshot(s=>{
    ops=s.docs.map(d=>({...d.data(),id:d.id}));
    if($("add").disabled)ready("Записи сохраняются в вашем аккаунте, другим они не видны.");
    render();
  },()=>say("Не удалось загрузить записи. Обновите страницу."));
}

document.querySelectorAll("#type button").forEach(b=>b.onclick=()=>setType(b.dataset.t));
$("form").onsubmit=async ev=>{ev.preventDefault();add()};
$("add").onclick=ev=>{ev.preventDefault();add()};
$("form").onkeydown=ev=>{if(ev.key==="Enter"&&ev.target.tagName==="INPUT"){ev.preventDefault();add()}};
async function add(){
  if($("add").disabled)return;
  const sum=Math.round(parseFloat($("amount").value.replace(/\s/g,"").replace(",","."))*100);
  const date=$("date").value;
  if(!(sum>0))return say("Введите сумму больше нуля.");
  if(!date)return say("Выберите дату.");
  const o={type,sum,date,cat:$("cat").value,note:$("note").value.trim(),at:Date.now()};
  $("add").disabled=true;
  try{
    await store.add("op"+o.at+Math.random().toString(36).slice(2,6),o);
    month=new Date(+date.slice(0,4),date.slice(5,7)-1,1);
    $("amount").value=$("note").value="";
    say("Добавлено: "+o.cat+", "+fmt(sum));render();
  }catch(x){say("Не удалось сохранить. Попробуйте ещё раз.")}
  $("add").disabled=false;
}
$("prev").onclick=()=>{month.setMonth(month.getMonth()-1);render()};
$("next").onclick=()=>{month.setMonth(month.getMonth()+1);render()};
$("csv").onclick=async()=>{
  const q=v=>'"'+String(v).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';
  const rows=[["Дата","Тип","Категория","Сумма","Комментарий"],...ops.map(o=>[o.date,o.type==="in"?"Доход":o.type==="save"?"Накопление":"Расход",o.cat,String(o.sum/100).replace(".",","),o.note])];
  const data="\ufeff"+rows.map(r=>r.map(q).join(";")).join("\r\n");
  try{
    if(downloads)await downloads.save({filename:"koshelek.csv",data});
    else{const a=el("a");a.href=URL.createObjectURL(new Blob([data],{type:"text/csv"}));a.download="koshelek.csv";a.click()}
  }catch(x){say("Файл не сохранён.")}
};
async function quick(input,t,cat){
  if($("add").disabled)return;
  const sum=Math.round(parseFloat($(input).value.replace(/\s/g,"").replace(",","."))*100);
  if(!(sum>0))return say("Введите сумму больше нуля.");
  const o={type:t,sum,cat,note:"",date:today.startsWith(key())?today:key()+"-01",at:Date.now()};
  $("add").disabled=true;
  try{await store.add("op"+o.at+Math.random().toString(36).slice(2,6),o);$(input).value="";say("Записано: "+cat+", "+fmt(sum))}
  catch(x){say("Не удалось сохранить. Попробуйте ещё раз.")}
  $("add").disabled=false;
}
[["kuIn","kuBtn","out",KU],["saveIn","saveBtn","save","Накопление"]].forEach(([i,b,t,c])=>{
  $(b).onclick=()=>quick(i,t,c);
  $(i).onkeydown=ev=>{if(ev.key==="Enter")quick(i,t,c)};
});

$("rentBtn").onclick=async()=>{
  const sum=Math.round(parseFloat($("rentIn").value.replace(/\s/g,"").replace(",","."))*100);
  if(!(sum>0))return say("Введите сумму больше нуля.");
  RENT=sum;
  try{localStorage.setItem(RENT_KEY,JSON.stringify(RENT))}catch(x){say("Браузер не сохраняет данные: квартплата сбросится после закрытия.")}
  $("rentIn").value="";
  say("Квартплата: "+fmt(RENT));
  render();
};
$("rentIn").onkeydown=ev=>{if(ev.key==="Enter")$("rentBtn").click()};

$("date").value=today;setType("out");loadRent();render();init();
