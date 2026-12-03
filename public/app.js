
var KENSAKU={
  // 全角と半角（NFKC）、大文字と小文字、カタカナとひらがな、空白の違いをなくす
  totonoeru:function(s){
    s=(s||'').normalize('NFKC').toLowerCase();
    s=s.replace(/[ァ-ヶ]/g,function(c){return String.fromCharCode(c.charCodeAt(0)-0x60);});
    return s.replace(/\s+/g,'');
  },
  // 空白（半角・全角）で区切った言葉に分け、それぞれを整える
  wakeru:function(q){
    var w=(q||'').normalize('NFKC').split(/\s+/), r=[];
    for(var i=0;i<w.length;i++){var t=KENSAKU.totonoeru(w[i]);if(t) r.push(t);}
    return r;
  },
  // 整えた商品名に、すべての言葉が含まれるか
  gaitou:function(mei,kotoba){
    for(var i=0;i<kotoba.length;i++){if(mei.indexOf(kotoba[i])===-1) return false;}
    return true;
  },
  // 候補：当てはまる商品名を重ねずに並べる。最初の言葉で始まる名前を先に、そのほかは表の順のまま
  kouho:function(shina,q,saidai){
    var kotoba=KENSAKU.wakeru(q), saki=[], ato=[], mita=Object.create(null);
    if(!kotoba.length) return [];
    for(var i=0;i<shina.length;i++){
      var s=shina[i];
      if(mita[s.namae]||!KENSAKU.gaitou(s.mei,kotoba)) continue;
      mita[s.namae]=true;
      (s.mei.indexOf(kotoba[0])===0?saki:ato).push(s.namae);
    }
    return saki.concat(ato).slice(0,saidai);
  },
  // 区分（色）と状態ごとの件数・在庫金額。「計」は通関済みと保税倉庫を合わせた数。金額は整数（円）を足すだけ
  shukei:function(gyou){
    var kekka={};
    ['aka','ki','midori','計'].forEach(function(i){
      kekka[i]={};
      ['計','通関済み','保税倉庫'].forEach(function(j){kekka[i][j]={ken:0,kin:0};});
    });
    gyou.forEach(function(g){
      [g.iro,'計'].forEach(function(i){['計',g.joutai].forEach(function(j){
        kekka[i][j].ken++;kekka[i][j].kin+=g.kingaku;
      });});
    });
    return kekka;
  },
  kanma:function(n){return String(n).replace(/\B(?=(\d{3})+(?!\d))/g,',');}
};

var SEIKYU={
  totonoeru:function(s){
    s=KENSAKU.totonoeru(s).normalize('NFD').replace(/[̀-ͯ]/g,'').normalize('NFC');
    return KENSAKU.totonoeru(s).replace(/・/g,'');
  },
  // 候補：言葉（空白区切り）をすべて含む名前・コード・別名を持つもの。文字の一致だけで決める
  kouho:function(lst,q,saidai){
    var w=(q||'').normalize('NFKC').split(/\s+/).map(SEIKYU.totonoeru).filter(function(x){return x;}), r=[];
    for(var i=0;i<lst.length&&r.length<saidai;i++){
      if(lst[i].sagasu.some(function(m){return KENSAKU.gaitou(m,w);})) r.push(i);
    }
    return r;
  },
  // 整数だけを読む（全角数字と3けたごとのカンマは可）。空欄は ''、読めなければ null
  seisu:function(s,sai,dai){
    s=(s||'').normalize('NFKC').trim();
    if(s==='') return '';
    if(!/^([0-9]+|[0-9]{1,3}(,[0-9]{3})+)$/.test(s)) return null;
    s=s.replace(/,/g,'').replace(/^0+(?=[0-9])/,'');
    if(s.length>9) return null;
    var n=parseInt(s,10);
    return n<sai||n>dai?null:n;
  },
  // 切り捨て。割り算で小数を作らないよう、余りを引いてから100で割る
  zei:function(g,ritsu){var x=g*ritsu;return (x-x%100)/100;},
  keisan:function(m){
    var g={10:0,8:0};
    m.forEach(function(x){g[x.ritsu]+=x.tanka*x.honsu;});
    var a=SEIKYU.zei(g[10],10), b=SEIKYU.zei(g[8],8);
    return {'税抜合計10%':g[10],'消費税10%':a,'税抜合計8%':g[8],'消費税8%':b,'税込合計':g[10]+g[8]+a+b};
  },
  id:function(d){
    function f(n){return (n<10?'0':'')+n;}
    return f(d.getFullYear()%100)+f(d.getMonth()+1)+f(d.getDate())+f(d.getHours())+f(d.getMinutes())+f(d.getSeconds());
  },
  hiduke:function(s){
    var m=/^(20[0-9]{2})-([0-9]{2})-([0-9]{2})$/.exec(s||'');
    if(!m) return false;
    var d=new Date(Date.UTC(+m[1],m[2]-1,+m[3]));
    return d.getUTCMonth()===m[2]-1&&d.getUTCDate()===+m[3];
  },
  // 確定できない理由の一覧（空なら確定できる）。x は画面の入力、D は埋め込んだデータ
  kensa:function(x,D){
    var e=[], aru=0;
    if(!SEIKYU.hiduke(x.hi)) e.push('請求日を入れてください');
    if(!D.torihiki.some(function(t){return t.mei===x.torihiki;})) e.push('取引先を一覧から選んでください');
    if(x.keishou!=='御中'&&x.keishou!=='様') e.push('敬称を選んでください');
    if(x.kigen!==''&&!SEIKYU.hiduke(x.kigen)) e.push('支払期限の日付が正しくありません');
    if(x.meisai.length>D.gyou) e.push('明細は'+D.gyou+'行までです');
    x.meisai.forEach(function(m,i){
      if(m.kara) return;
      aru++;
      var n='明細'+(i+1)+'：', s=D.shohin.filter(function(y){return y.code===m.code;})[0];
      if(!s){e.push(n+(m.moji?'「'+m.moji+'」は商品マスタにありません。一覧から選んでください':'商品を選んでください'));}
      else if(s.kanri&&D.basho.indexOf(m.basho)===-1) e.push(n+'出荷元を選んでください');
      if(!SEIKYU.hiduke(m.nouhin)) e.push(n+'納品日を入れてください');
      if(SEIKYU.seisu(m.honsu,1,D.honsuMax)===''||SEIKYU.seisu(m.honsu,1,D.honsuMax)===null) e.push(n+'本数は1〜'+KENSAKU.kanma(D.honsuMax)+'の整数です');
      if(SEIKYU.seisu(m.henkou,0,D.tankaMax)===null) e.push(n+'変更単価は0〜'+KENSAKU.kanma(D.tankaMax)+'の整数です');
    });
    if(!aru) e.push('明細がありません');
    return e;
  },
  // 計算できる明細（書きかけの行は除く）
  gyou:function(x,D){
    var r=[];
    x.meisai.forEach(function(m){
      var s=D.shohin.filter(function(y){return y.code===m.code;})[0], h=SEIKYU.seisu(m.honsu,1,D.honsuMax), t=SEIKYU.seisu(m.henkou,0,D.tankaMax);
      if(m.kara||!s||h===''||h===null||t===null) return;
      r.push({code:s.code,mei:s.mei,ritsu:s.ritsu,basho:s.kanri?m.basho:'',honsu:h,henkou:t,
              tanka:t===''?s.tanka:t,kin:(t===''?s.tanka:t)*h,nouhin:m.nouhin});
    });
    return r;
  },
  // 出荷元の在庫についての注意（確定は止めない。前受金・通関前・入荷前に請求書を出すことがあるため）。
  // 在庫はデータを作ったときの在庫表のもの。同じ商品・同じ出荷元の明細は本数を合わせて比べる
  chuui:function(x,D){
    if(!D.zaikoJiten) return [];
    var gou={}, saisho={}, r=[];
    x.meisai.forEach(function(m,i){
      var s=D.shohin.filter(function(y){return y.code===m.code;})[0], h=SEIKYU.seisu(m.honsu,1,D.honsuMax);
      if(m.kara||!s||!s.kanri||!s.zaiko||D.basho.indexOf(m.basho)===-1) return;
      var k=s.code+'\n'+m.basho;
      if(!(k in saisho)){saisho[k]=i;gou[k]=0;}
      if(typeof h==='number') gou[k]+=h;
    });
    Object.keys(saisho).sort(function(a,b){return saisho[a]-saisho[b];}).forEach(function(k){
      var i=saisho[k], m=x.meisai[i], s=D.shohin.filter(function(y){return y.code===m.code;})[0], n=s.zaiko[m.basho];
      if(n===0) r.push('明細'+(i+1)+'：'+m.basho+'に「'+s.mei+'」の在庫がありません');
      else if(gou[k]>n) r.push('明細'+(i+1)+'：'+m.basho+'の「'+s.mei+'」の在庫は'+KENSAKU.kanma(n)+'本で、この請求書では合わせて'+KENSAKU.kanma(gou[k])+'本です');
    });
    return r;
  },
  // 出荷元の選択肢の表示（在庫の情報があれば本数をつける）
  bashoMei:function(s,b,D){
    if(!D.zaikoJiten||!s||!s.kanri||!s.zaiko) return b;
    var n=s.zaiko[b];
    return n>0?b+'（在庫'+KENSAKU.kanma(n)+'本）':b+'（在庫なし）';
  },
  // 最初から選んでおく出荷元（在庫が1か所だけのとき、その場所。ほかは ''）
  bashoHajime:function(s,D){
    if(!D.zaikoJiten||!s||!s.kanri||!s.zaiko) return '';
    var aru=D.basho.filter(function(b){return s.zaiko[b]>0;});
    return aru.length===1?aru[0]:'';
  },
  // 確定した請求書の題名（印刷からPDFにするときのファイル名になる）。例：20261205_○○商店_450000_請求書_261203122030
  // ファイル名に使えない文字（\ / : * ? " < > | と制御文字）は「_」にし、前後の空白と、先頭の「.」は除く
  daimei:function(x,id,goukei){
    var t=(x.torihiki||'').replace(/[\\\/:*?"<>|\u0000-\u001f\u007f]/g,'_').trim().replace(/^\.+/,'');
    return x.hi.replace(/-/g,'')+'_'+t+'_'+goukei+'_請求書_'+id;
  },
  csv:function(x,id,D){
    function q(v){v=String(v);return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}
    var g=SEIKYU.gyou(x,D), k=SEIKYU.keisan(g), r=[D.retsu];
    g.forEach(function(m,i){
      r.push([D.han,i+1,id,x.hi,x.torihiki,m.code,m.mei,m.basho,m.honsu,m.tanka,m.kin,m.ritsu,m.nouhin,x.keishou,x.kigen,m.henkou,
              k['税抜合計10%'],k['消費税10%'],k['税抜合計8%'],k['消費税8%'],k['税込合計'],g.length]);
    });
    return '﻿'+r.map(function(l){return l.map(q).join(',')+'\r\n';}).join('');
  }
};

// 請求書の画面を動かす。D は data_tsukuru の形のデータ（HTML に入れたもの、またはスマホで選んだファイルのもの）
function seikyuHajimeru(D){
  var K=KENSAKU.kanma;
  var $=function(s,p){return (p||document).querySelector(s);};
  var kakutei=null, csvMoji='', hozonZumi=true, maeId='', gyouBan=0, motoDaimei=document.title;
  function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e;}
  $('#kaisha').textContent=D.jisha.kaisha;$('#jiten').textContent=D.jiten;$('#sample-ue').hidden=!D.jisha.sample;
  $('#nyuryoku').hidden=false;  // JSが動くときだけ入力欄を出す

  // 検索して選ぶ欄。選んだものが変わると onErabu(番号か -1) を呼ぶ
  function kensakuRan(waku,lst,hyouji,onErabu,na){
    var inp=$('input',waku), ul=$('ul',waku), ima=-1, k=[], erabi=-1;
    ul.id='kouho-'+na;inp.setAttribute('aria-controls',ul.id);
    function tojiru(){ul.hidden=true;k=[];ima=-1;inp.setAttribute('aria-expanded','false');inp.removeAttribute('aria-activedescendant');}
    function dasu(){
      k=SEIKYU.kouho(lst,inp.value,50);ima=-1;ul.innerHTML='';inp.removeAttribute('aria-activedescendant');
      k.forEach(function(n,i){
        var li=el('li','',hyouji(lst[n]));li.id=ul.id+'-'+i;li.setAttribute('role','option');li.setAttribute('aria-selected','false');
        li.addEventListener('mousedown',function(e){e.preventDefault();});
        li.addEventListener('click',function(){kimeru(n);});
        ul.appendChild(li);
      });
      ul.hidden=!k.length;inp.setAttribute('aria-expanded',k.length?'true':'false');
    }
    function kimeru(n){erabi=n;inp.value=lst[n].mei;tojiru();onErabu(n);}
    function henka(){if(kakutei||(erabi>=0&&inp.value===lst[erabi].mei)) return;erabi=-1;onErabu(-1);dasu();}
    inp.addEventListener('input',henka);
    // 変換中（確定前）も反応する。選んだ名前のままなら選択を消さない
    inp.addEventListener('compositionupdate',function(){setTimeout(henka,0);});
    inp.addEventListener('focus',function(){if(erabi<0&&!kakutei) dasu();});
    inp.addEventListener('blur',tojiru);
    inp.addEventListener('keydown',function(e){
      if(e.isComposing||e.keyCode===229) return;
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        if(ul.hidden) dasu();
        if(!k.length) return;
        e.preventDefault();
        ima=e.key==='ArrowDown'?(ima+1)%k.length:(ima<=0?k.length-1:ima-1);
        [].forEach.call(ul.children,function(li,i){li.setAttribute('aria-selected',i===ima?'true':'false');});
        inp.setAttribute('aria-activedescendant',ul.id+'-'+ima);ul.children[ima].scrollIntoView({block:'nearest'});
      }else if(e.key==='Enter'){if(!ul.hidden&&ima>=0){e.preventDefault();kimeru(k[ima]);}}
      else if(e.key==='Escape'&&!ul.hidden){e.preventDefault();tojiru();}
    });
    return {kara:function(){erabi=-1;inp.value='';tojiru();}};
  }

  var tori=-1;
  var toriRan=kensakuRan($('#tori'),D.torihiki,function(t){return t.mei;},function(n){tori=n;koushin();},'tori');
  var meisai=$('#meisai'), hina=$('#hina');
  function tasu(){
    if(meisai.children.length>=D.gyou) return;
    var g=hina.content.firstElementChild.cloneNode(true);
    g.erabi=-1;
    var sel=$('.basho',g);
    [['','選んでください']].concat(D.basho.map(function(b){return [b,b];})).forEach(function(b){
      var o=el('option','',b[1]);o.value=b[0];sel.appendChild(o);
    });
    kensakuRan($('.shohin',g),D.shohin,function(s){return s.code+'｜'+s.mei;},function(n){
      g.erabi=n;
      var s=D.shohin[n], nashi=!!s&&!s.kanri;
      sel.disabled=nashi;
      // 商品を選び直したら、出荷元をその商品に合わせて選び直す（前の商品の出荷元を残さない）
      [].forEach.call(sel.options,function(o){if(o.value) o.textContent=SEIKYU.bashoMei(s,o.value,D);});
      sel.value=nashi?'':SEIKYU.bashoHajime(s,D);
      $('.hyoujun',g).textContent=s?'標準 '+K(s.tanka)+'円・'+s.ritsu+'%':'';
      koushin();
    },'s'+(++gyouBan));
    g.addEventListener('input',koushin);g.addEventListener('change',koushin);
    $('.kesu',g).addEventListener('click',function(){g.remove();if(!meisai.children.length) tasu();koushin();});
    meisai.appendChild(g);koushin();
  }
  function nyuryoku(){
    return {hi:$('#hi').value,torihiki:tori<0?'':D.torihiki[tori].mei,keishou:$('#keishou').value,kigen:$('#kigen').value,
      meisai:[].map.call(meisai.children,function(g){
        var m={code:g.erabi<0?'':D.shohin[g.erabi].code,moji:$('.shohin input',g).value.trim(),basho:$('.basho',g).value,
               nouhin:$('.nouhin',g).value,honsu:$('.honsu',g).value.trim(),henkou:$('.henkou',g).value.trim()};
        m.kara=!m.code&&!m.moji&&!m.basho&&!m.nouhin&&!m.honsu&&!m.henkou;
        return m;
      })};
  }
  function koushin(){
    if(kakutei) return;
    var x=nyuryoku(), e=SEIKYU.kensa(x,D), k=SEIKYU.keisan(SEIKYU.gyou(x,D));
    [].forEach.call(meisai.children,function(g,i){
      var r=SEIKYU.gyou({meisai:[x.meisai[i]]},D)[0];
      $('.ban',g).textContent=i+1;
      $('.kin',g).textContent=r?K(r.kin)+'円':'—';
    });
    document.querySelectorAll('[data-k]').forEach(function(d){d.textContent=K(k[d.dataset.k])+'円';});
    var ul=$('#riyuu');ul.innerHTML='';e.forEach(function(t){ul.appendChild(el('li','',t));});
    $('#riyuu-waku').hidden=!e.length;$('#kakutei').disabled=e.length>0;
    var c=SEIKYU.chuui(x,D), cu=$('#chuui');cu.innerHTML='';c.forEach(function(t){cu.appendChild(el('li','',t));});
    $('#chuui-waku').hidden=!c.length;$('#chuui-jiten').textContent=D.zaikoJiten;
    $('#tasu').disabled=meisai.children.length>=D.gyou;
    $('#kensu').textContent=meisai.children.length+'／'+D.gyou+'行';
    hozonZumi=x.meisai.every(function(m){return m.kara;})&&!x.torihiki;
  }
  function hi(s){return s?s.replace(/-/g,'/'):'';}
  function kami(x,id){
    var a=$('#kami'), g=SEIKYU.gyou(x,D), k=SEIKYU.keisan(g), j=D.jisha;
    a.innerHTML='';a.style.fontSize='';
    a.appendChild(el('div','p-dai','納品書・請求書'));
    if(j.sample) a.appendChild(el('div','p-sample','サンプル（価格・本数・取引先・登録番号はすべて架空です）'));
    var ue=el('div','p-ue'), l=el('div'), r=el('div','p-migi');
    l.appendChild(el('div','p-ate',x.torihiki+'　'+x.keishou));
    l.appendChild(el('div','','下記の通り、ご請求申し上げます。'));
    l.appendChild(el('div','p-sou','ご請求金額（税込）　'+K(k['税込合計'])+'円'));
    l.appendChild(el('div','','お支払期限　'+hi(x.kigen)));
    ['請求書ID　'+id,'請求日　'+hi(x.hi),j.kaisha,j.juusho,'電話番号：'+j.denwa,'登録番号：'+j.touroku].forEach(function(t){r.appendChild(el('div','',t));});
    ue.appendChild(l);ue.appendChild(r);a.appendChild(ue);
    function hyo(c,mid,gy){
      var t=el('table',c), h=el('tr');
      mid.forEach(function(m){h.appendChild(el('th','',m));});
      t.appendChild(el('thead')).appendChild(h);
      var b=t.appendChild(el('tbody'));
      gy.forEach(function(z){var tr=b.appendChild(el('tr'));z.forEach(function(v){tr.appendChild(el('td',/^[0-9,]+$/.test(v)?'n':'',v));});});
      return t;
    }
    a.appendChild(hyo('p-mei',['商品コード','商品名','納品日','数量','単価（税抜）','税率(%)','金額（税抜）'],g.map(function(m){
      return [m.code,m.mei+(m.ritsu===8?'　※軽減税率対象':''),hi(m.nouhin),K(m.honsu),K(m.tanka),String(m.ritsu),K(m.kin)];})));
    a.appendChild(el('div','','※は軽減税率（8%）の対象です'));
    a.appendChild(hyo('p-kei',['税率','税抜合計','消費税'],[['10%対象',K(k['税抜合計10%']),K(k['消費税10%'])],
      ['8%対象（軽減）',K(k['税抜合計8%']),K(k['消費税8%'])],['税込合計','',K(k['税込合計'])]]));
    a.appendChild(el('div','p-shita','お支払い先：'+j.furikomi));
    a.appendChild(el('div','','※振込手数料はお客様にてご負担願います'));
  }
  // 長い商品名が20行あっても A4 縦1枚に収まるよう、入るまで字を小さくする（画面に出してから測る）
  function osameru(){
    var a=$('#kami'), s=10;
    a.style.minHeight='0';
    for(;s>4;s-=0.25){a.style.fontSize=s+'pt';if(a.getBoundingClientRect().height<=a.getBoundingClientRect().width*268/184) break;}
    a.style.minHeight='';
  }
  function tomeru(t){
    document.querySelectorAll('#nyuryoku input,#nyuryoku select,#nyuryoku button').forEach(function(e){
      if(t){e.dataset.mae=e.disabled?'1':'';e.disabled=true;}else{e.disabled=e.dataset.mae==='1';}
    });
  }
  // 「はい」を押したときだけ進む確認
  function kiku(bun,f){
    $('#kiku-bun').textContent=bun;$('#kiku').hidden=false;$('#hai').onclick=function(){$('#kiku').hidden=true;f();};$('#iie').focus();
  }
  $('#iie').addEventListener('click',function(){$('#kiku').hidden=true;});

  $('#kakutei').addEventListener('click',function(){
    var x=nyuryoku();
    if(kakutei||SEIKYU.kensa(x,D).length) return koushin();
    var id=SEIKYU.id(new Date());
    // 同じ秒に続けて確定したときは、次の秒まで待つ（番号を重ねない・時刻をごまかさない）
    if(id<=maeId){$('#matsu').hidden=false;setTimeout(function(){$('#kakutei').click();},200);return;}
    $('#matsu').hidden=true;
    maeId=id;kakutei={x:x,id:id};csvMoji=SEIKYU.csv(x,id,D);hozonZumi=false;
    kami(x,id);tomeru(true);
    $('#nyuryoku').hidden=true;$('#kekka').hidden=false;$('#id').textContent=id;$('#csv').value=csvMoji.slice(1);
    $('#hozon-jou').textContent='CSVはまだ保存していません。';
    document.title=SEIKYU.daimei(x,id,SEIKYU.keisan(SEIKYU.gyou(x,D))['税込合計']);document.body.classList.add('kakutei');
    osameru();window.scrollTo(0,0);
  });
  function modoru(){
    kakutei=null;csvMoji='';tomeru(false);$('#kekka').hidden=true;$('#nyuryoku').hidden=false;$('#kami').innerHTML='';$('#csv').value='';
    document.title=motoDaimei;document.body.classList.remove('kakutei');koushin();window.scrollTo(0,0);
  }
  $('#insatsu').addEventListener('click',function(){window.print();});
  $('#hozon').addEventListener('click',function(){
    var u=URL.createObjectURL(new Blob([csvMoji],{type:'text/csv;charset=utf-8'})), a=el('a');
    a.href=u;a.download='請求書_'+kakutei.id+'.csv';document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(u);},60000);
    hozonZumi=true;$('#hozon-jou').textContent='保存の操作をしました。「請求書_'+kakutei.id+'.csv」があるか確かめてください。';
  });
  // 共有して保存：CSVをファイルとして、端末の共有メニューに渡す（通信はしない。渡した先のアプリが保存する）
  function csvFile(){return new File([csvMoji],'請求書_'+kakutei.id+'.csv',{type:'text/csv'});}
  var kyouyuu=$('#kyouyuu');
  try{kyouyuu.hidden=!(navigator.canShare&&navigator.share&&navigator.canShare({files:[new File(['x'],'a.csv',{type:'text/csv'})]}));}catch(e){kyouyuu.hidden=true;}
  kyouyuu.addEventListener('click',function(){
    var id=kakutei.id;
    // 押した直後に呼ぶ（間に待ちを入れると、ブラウザが共有を許さない）
    navigator.share({files:[csvFile()]}).then(function(){
      if(!kakutei||kakutei.id!==id) return;
      hozonZumi=true;$('#hozon-jou').textContent='保存の操作をしました。共有先に「請求書_'+id+'.csv」があるか確かめてください。';
    },function(e){
      if(!kakutei||kakutei.id!==id) return;
      $('#hozon-jou').textContent=e&&e.name==='AbortError'?'共有をやめました。CSVはまだ保存していません。':'共有できませんでした。「取り込み用CSVを保存」か「CSVをコピー」を使ってください。';
    });
  });
  $('#kopi').addEventListener('click',function(){
    var t=$('#csv');$('#csv-waku').open=true;t.focus();t.setSelectionRange(0,t.value.length);
    var ok=false;try{ok=document.execCommand('copy');}catch(e){}
    $('#hozon-jou').textContent=ok?'CSVの中身をコピーしました。「請求書_'+kakutei.id+'.csv」という名前のUTF-8のファイルに貼り付けて保存してください。':'コピーできませんでした。下の枠の中身を選んでコピーしてください。';
  });
  $('#naosu').addEventListener('click',function(){
    kiku('内容を直すと、もう一度確定したときに請求書IDが新しくなります。すでに渡した請求書や保存したCSVは使わず、必ず捨ててください（両方を取り込むと在庫が二重に減ります）。直しますか？',modoru);
  });
  $('#tsugi').addEventListener('click',function(){
    function f(){
      modoru();meisai.innerHTML='';tori=-1;toriRan.kara();$('#keishou').value='';$('#kigen').value='';tasu();
    }
    if(hozonZumi) f(); else kiku('CSVがまだ保存されていません。このまま次へ進むと、この請求書は取り込めなくなります。進みますか？',f);
  });
  $('#tasu').addEventListener('click',tasu);
  ['#hi','#kigen','#keishou'].forEach(function(s){$(s).addEventListener('input',koushin);$(s).addEventListener('change',koushin);});
  window.addEventListener('beforeunload',function(e){if(!hozonZumi){e.preventDefault();e.returnValue='';}});
  tasu();
}

var APP=(function(){
  var KEY='kaikei-sumaho-data', KEISHIKI="スマホ用データ2", KOTEI={"han": "請求書作成画面1", "gyou": 20, "basho": ["大森廻漕店", "田野", "神戸事務所"], "retsu": ["形式", "No", "請求書ID", "請求日", "取引先", "商品コード", "商品名", "出荷元", "本数", "単価", "金額", "税率", "納品日", "敬称", "支払期限", "変更単価", "税抜合計10%", "消費税10%", "税抜合計8%", "消費税8%", "税込合計", "明細数"], "honsuMax": 99999, "tankaMax": 99999999}, JOUGEN=10485760;
  function seisu(v,a,b){return typeof v==='number'&&Math.floor(v)===v&&v>=a&&v<=b;}
  function moji(v){return typeof v==='string';}
  function hairetsu(v,f){return Array.isArray(v)&&v.every(f);}
  // 読み込んだデータが、この画面で使える形かどうか（使えなければ理由、使えれば ''）
  function kensa(d){
    if(!d||typeof d!=='object') return 'データの形が違います';
    if(d['形式']!==KEISHIKI) return 'この画面とデータの形式が違います（データ：'+String(d['形式'])+'／画面：'+KEISHIKI+'）。データを作り直してください';
    if(!moji(d['作成日時'])||!/^20[0-9]{2}-[0-9]{2}-[0-9]{2}T/.test(d['作成日時'])) return '作成日時がありません';
    var s=d.seikyu;
    if(!s||s.han!==KOTEI.han||s.gyou!==KOTEI.gyou||JSON.stringify(s.basho)!==JSON.stringify(KOTEI.basho)||JSON.stringify(s.retsu)!==JSON.stringify(KOTEI.retsu)
       ||s.honsuMax!==KOTEI.honsuMax||s.tankaMax!==KOTEI.tankaMax||!moji(s.jiten)) return '請求書のデータの形が違います';
    var j=s.jisha;
    if(!j||!['kaisha','juusho','denwa','touroku','furikomi'].every(function(k){return moji(j[k]);})||typeof j.sample!=='boolean') return '自社のデータの形が違います';
    if(!hairetsu(s.shohin,function(x){return x&&moji(x.code)&&x.code&&moji(x.mei)&&x.mei&&seisu(x.tanka,0,KOTEI.tankaMax)&&(x.ritsu===10||x.ritsu===8)
       &&typeof x.kanri==='boolean'&&hairetsu(x.sagasu,moji);})||!s.shohin.length) return '商品のデータの形が違います';
    if(!hairetsu(s.torihiki,function(x){return x&&moji(x.mei)&&x.mei&&hairetsu(x.sagasu,moji);})||!s.torihiki.length) return '取引先のデータの形が違います';
    if(!d.zaiko||!moji(d.zaiko.html)||!moji(d.zaiko.midashi)) return '在庫表のデータの形が違います';
    if(!moji(s.zaikoJiten)) return '出荷元の在庫のデータの形が違います';
    if(s.zaikoJiten&&!s.shohin.every(function(x){return x.zaiko&&typeof x.zaiko==='object'&&!Array.isArray(x.zaiko)
       &&JSON.stringify(Object.keys(x.zaiko).sort())===JSON.stringify(KOTEI.basho.slice().sort())
       &&KOTEI.basho.every(function(b){return seisu(x.zaiko[b],0,1e9);});})) return '出荷元の在庫のデータの形が違います';
    return '';
  }
  function hyouji(d){
    var t=d['作成日時'].replace('T',' ').slice(0,16), hi=Math.floor((Date.now()-Date.parse(d['作成日時']))/86400000);
    return 'データ：'+t+' 作成'+(hi>=1?'（'+hi+'日前）':'')+'　商品 '+d.seikyu.shohin.length+'件・取引先 '+d.seikyu.torihiki.length+'件・在庫 '+d.zaiko.midashi+'末';
  }
  function yomu(){try{var d=JSON.parse(localStorage.getItem(KEY));return kensa(d)?null:d;}catch(e){return null;}}
  function hajimeru(){
    var $=function(s){return document.querySelector(s);}, d=yomu(), jou=$('#app-jou'), mise=function(t){jou.textContent=t;};
    $('#app-nashi').hidden=!!d;$('#app-aru').hidden=!d;$('#app-kesu').hidden=!d;
    $('#app-erabu-mei').textContent=d?'データを読み直す':'データを選ぶ';
    if(d){
      mise(hyouji(d));
      seikyuHajimeru(d.seikyu);
      $('#ugokanai').hidden=true;  // 請求書の画面が動いたので「動いていません」を消す（パソコン版と同じ）
      $('#app-zaiko').srcdoc=d.zaiko.html;
      function tab(n){
        ['seikyu','zaiko'].forEach(function(x){$('#app-'+x+'-ban').hidden=x!==n;$('#app-tab-'+x).setAttribute('aria-selected',x===n?'true':'false');});
      }
      $('#app-tab-seikyu').addEventListener('click',function(){tab('seikyu');});
      $('#app-tab-zaiko').addEventListener('click',function(){tab('zaiko');});
      tab('seikyu');
    }else mise('データがまだありません。');
    $('#app-file').addEventListener('change',function(){
      var f=this.files&&this.files[0];this.value='';
      if(!f) return;
      if(f.size>JOUGEN) return mise('ファイルが大きすぎます。スマホ用データを選んでください。');
      f.text().then(function(t){
        var x;try{x=JSON.parse(t);}catch(e){return mise('読めないファイルです。スマホ用データ（.json）を選んでください。');}
        var e=kensa(x);if(e) return mise('読めません：'+e);
        try{localStorage.setItem(KEY,JSON.stringify(x));}catch(e2){return mise('このiPhoneに覚えられませんでした（空き容量やプライベートブラウズを確かめてください）。');}
        location.reload();
      },function(){mise('ファイルを読めませんでした。');});
    });
    var kesu=$('#app-kesu'), hontou=$('#app-hontou');
    kesu.addEventListener('click',function(){hontou.hidden=false;hontou.focus();});
    hontou.addEventListener('click',function(){localStorage.removeItem(KEY);location.reload();});
    $('#app-yameru').addEventListener('click',function(){hontou.hidden=true;$('#app-yameru').hidden=true;});
    kesu.addEventListener('click',function(){$('#app-yameru').hidden=false;});
  }
  return {kensa:kensa,hajimeru:hajimeru};
})();
APP.hajimeru();
