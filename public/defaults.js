(function(){
const d={v:2,
 themes:[
  {id:'t1',name:'Midnight',font:'Segoe UI',weight:600,size:124,lineHeight:1.25,color:'#ffffff',bg:'#0b1a33',bg2:'#1d3b6e',bgImage:'',align:'center',valign:'middle',shadow:true,upper:false},
  {id:'t2',name:'Warm Sunday',font:'Georgia',weight:400,size:124,lineHeight:1.3,color:'#fff8ec',bg:'#3a1d12',bg2:'#a04a24',bgImage:'',align:'center',valign:'middle',shadow:true,upper:false},
  {id:'t3',name:'Clean White',font:'Segoe UI',weight:700,size:124,lineHeight:1.2,color:'#14181f',bg:'#f4f1ea',bg2:'#f4f1ea',bgImage:'',align:'center',valign:'middle',shadow:false,upper:true}
 ],
 lower:{font:'Segoe UI',weight:600,size:46,color:'#ffffff',box:'#0b1a33',boxOpacity:0.85,radius:10,bottom:7,width:78,align:'center',anim:'slide',accent:'#f2b544'},
 songs:[
  {id:'g1',title:'Amazing Grace',author:'John Newton',lines:2,lyrics:'Verse 1\nAmazing grace! How sweet the sound\nThat saved a wretch like me!\nI once was lost, but now am found;\nWas blind, but now I see.\n\nVerse 2\n\'Twas grace that taught my heart to fear,\nAnd grace my fears relieved;\nHow precious did that grace appear\nThe hour I first believed.'},
  {id:'g2',title:'Holy, Holy, Holy',author:'Reginald Heber',lines:2,lyrics:'Verse 1\nHoly, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee;\nHoly, holy, holy, merciful and mighty!\nGod in three Persons, blessed Trinity!'}
 ],
 items:[
  {id:'i1',type:'slides',title:'Welcome',theme:'t1',slides:[{id:'a1',label:'',text:'Welcome!'},{id:'a2',label:'',text:'We\'re so glad you\'re here'}]}
 ],
 favorites:[
  {id:'f1',label:'Logo',text:'OUR CHURCH',theme:'t1'},
  {id:'f2',label:'Blank',text:'',theme:'t1'}
 ],
 live:null,layers:{text:true,black:false,lower:false},media:[],vctl:{seq:0,state:'play'},bible:{tr:null,perSlide:1,numbers:true}
};
if(typeof module!=='undefined')module.exports=d;else window.DEFAULTS=d;
})();
