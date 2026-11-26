// Book list, book-name matching, reference parsing and CSV parsing for the Bible feature.
const BOOKS=[['Genesis','Gen'],['Exodus','Exo'],['Leviticus','Lev'],['Numbers','Num'],['Deuteronomy','Deu'],['Joshua','Jos'],['Judges','Jdg'],['Ruth','Rut'],['1 Samuel','1Sa'],['2 Samuel','2Sa'],['1 Kings','1Ki'],['2 Kings','2Ki'],['1 Chronicles','1Ch'],['2 Chronicles','2Ch'],['Ezra','Ezr'],['Nehemiah','Neh'],['Esther','Est'],['Job','Job'],['Psalms','Psa'],['Proverbs','Pro'],['Ecclesiastes','Ecc'],['Song of Solomon','Sng'],['Isaiah','Isa'],['Jeremiah','Jer'],['Lamentations','Lam'],['Ezekiel','Ezk'],['Daniel','Dan'],['Hosea','Hos'],['Joel','Jol'],['Amos','Amo'],['Obadiah','Oba'],['Jonah','Jon'],['Micah','Mic'],['Nahum','Nam'],['Habakkuk','Hab'],['Zephaniah','Zep'],['Haggai','Hag'],['Zechariah','Zec'],['Malachi','Mal'],
['Matthew','Mat'],['Mark','Mrk'],['Luke','Luk'],['John','Jhn'],['Acts','Act'],['Romans','Rom'],['1 Corinthians','1Co'],['2 Corinthians','2Co'],['Galatians','Gal'],['Ephesians','Eph'],['Philippians','Php'],['Colossians','Col'],['1 Thessalonians','1Th'],['2 Thessalonians','2Th'],['1 Timothy','1Ti'],['2 Timothy','2Ti'],['Titus','Tit'],['Philemon','Phm'],['Hebrews','Heb'],['James','Jas'],['1 Peter','1Pe'],['2 Peter','2Pe'],['1 John','1Jn'],['2 John','2Jn'],['3 John','3Jn'],['Jude','Jud'],['Revelation','Rev']];
const BOOK_ALIAS={jn:'John',joh:'John',mt:'Matthew',matt:'Matthew',mk:'Mark',mr:'Mark',lk:'Luke',ps:'Psalms',psalm:'Psalms',pss:'Psalms',psm:'Psalms',sos:'Song of Solomon',song:'Song of Solomon',songofsongs:'Song of Solomon',songs:'Song of Solomon',canticles:'Song of Solomon',phil:'Philippians',philem:'Philemon',judg:'Judges',jas:'James',jm:'James',revelations:'Revelation',revelationofjohn:'Revelation',theRevelation:'Revelation',ezek:'Ezekiel',ecclesiasticus:null,qoheleth:'Ecclesiastes',deut:'Deuteronomy',dt:'Deuteronomy',prov:'Proverbs',rom:'Romans',heb:'Hebrews',acts:'Acts',actsoftheapostles:'Acts'};
const _normName=s=>String(s).toLowerCase().trim()
  .replace(/^(iii|ii|i|first|second|third|1st|2nd|3rd)(?=[\s.])/,m=>({i:'1',ii:'2',iii:'3',first:'1',second:'2',third:'3','1st':'1','2nd':'2','3rd':'3'}[m]))
  .replace(/[^a-z0-9]/g,'');
const _BOOKN=BOOKS.map(([n,a])=>[_normName(n),a.toLowerCase()]);
function findBook(q){
  const n=_normName(q);if(!n||!/[a-z]/.test(n))return -1;
  if(BOOK_ALIAS[n])return BOOKS.findIndex(b=>b[0]===BOOK_ALIAS[n]);
  let i=_BOOKN.findIndex(([nm,ab])=>nm===n||ab===n);if(i>=0)return i;
  if(n.replace(/^\d/,'').length<2)return -1;
  return _BOOKN.findIndex(([nm])=>nm.startsWith(n));
}
function isExactBook(q){const n=_normName(q);return !!BOOK_ALIAS[n]||_BOOKN.some(([nm,ab])=>nm===n||ab===n)}
// "John 3:16-18", "jn 3 16", "1 cor 13", "Ps 23.1-3", "Psalm 23"
function parseRef(q){
  const m=String(q).trim().match(/^((?:[1-3]|i{1,3})?\s*[a-z][a-z .]*?)\s*(\d+)(?:\s*[:. ]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?\s*$/i);
  if(!m)return null;const b=findBook(m[1]);if(b<0)return null;
  const v1=m[3]?+m[3]:null,v2=m[4]?Math.max(+m[4],v1):v1;
  return {b,c:+m[2],v1,v2};
}
const _SUP='⁰¹²³⁴⁵⁶⁷⁸⁹';const sup=n=>String(n).split('').map(d=>_SUP[d]).join('');
function refStr(b,c,v1,v2){return `${BOOKS[b][0]} ${c}:${v1}${v2>v1?'–'+v2:''}`}
function parseCSV(text){
  text=text.replace(/^﻿/,'');
  const first=text.slice(0,text.indexOf('\n')>0?text.indexOf('\n'):text.length);
  const delim=[',','\t',';','|'].map(d=>[d,first.split(d).length]).sort((a,b)=>b[1]-a[1])[0][0];
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const ch=text[i];
    if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
    else if(ch==='"'&&f==='')q=true;
    else if(ch===delim){row.push(f);f=''}
    else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);f='';if(row.length>1||row[0]!=='')rows.push(row);row=[]}
    else f+=ch;
  }
  if(f!==''||row.length){row.push(f);rows.push(row)}
  return rows;
}
