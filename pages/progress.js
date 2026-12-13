(function () {
  'use strict';
  var root = document.getElementById('boot');
  var stage = document.getElementById('stage');
  if (!root || !stage) return;
  function add(tag, name, parent, text) {
    var el = document.createElement(tag);
    el.className = name;
    el.textContent = text || '';
    if (parent) parent.appendChild(el);
    else root.insertBefore(el,stage);
    return el;
  }
  var pct = add('div','percentage');
  var grid = add('div','stages');
  var rows = [];
  for (var i=0;i<5;i++) {
    rows.push([add('span','name',grid),add('progress','',grid),add('span','bytes',grid)]);
  }
  var detail = add('div','device',root);
  var credit = add('div','credit',root,'ported by xreamm');
  var platform = (navigator.deviceMemory ? navigator.deviceMemory+'+ GB · ' : '') +
    (navigator.hardwareConcurrency || '?')+' cores';
  var stats = new URLSearchParams(location.search).get('stats')!=='0';
  if (!stats) grid.hidden=detail.hidden=true;
  function paint() {
    var n = Math.round(Number(root.getAttribute('aria-valuenow'))||0);
    pct.textContent = n+'%';
    pct.style.backgroundPosition = (-50*n)+'px 0';
  }
  new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['aria-valuenow']});
  paint();
  window.webcraftLoading = function(names,values,labels,mode) {
    for(var j=0;j<5;j++) {
      var line = rows[j];
      line[0].textContent=names[j];
      line[0].className='name '+(values[j]===1?'done':values[j]>0?'active':'');
      line[1].value=values[j];
      line[2].textContent=labels[j]||'';
    }
    detail.textContent=(/Mobi/i.test(navigator.userAgent)?'Phone':'Computer')+' — '+platform+' — '+mode;
  };
  window.webcraftLoading(['module','archives','scripts','indexes','host boot'],[0,0,0,0,0],[],'WebCraft · Java 26.3');
})();
