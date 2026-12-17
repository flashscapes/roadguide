// ─────────────────────────────────────────────────────────
// AI CHAT PANEL
// ─────────────────────────────────────────────────────────
var VERCEL_URL = 'https://roadguide-lime.vercel.app';
 
var aiHistory  = [];
var aiLandmark = null;
var aiRecog    = null;
 
// ─────────────────────────────────────────────────────────
// OPENAI TTS VOICE ENGINE
// ─────────────────────────────────────────────────────────
var _ttsAudio   = null;
var _ttsPlaying = false;
 
function aiSpeak(text, onEnd) {
  aiSpeakStop();
 
  _ttsAudio = new Audio();
 
  fetch(VERCEL_URL + '/api/speak?text=' + encodeURIComponent(text))
  .then(function(r) {
    if (!r.ok) throw new Error('TTS failed');
    return r.blob();
  })
  .then(function(blob) {
    var url = URL.createObjectURL(blob);
    _ttsAudio.src = url;
    _ttsPlaying = true;
    _ttsAudio.onended = function() {
      _ttsPlaying = false;
      URL.revokeObjectURL(url);
      if (onEnd) onEnd();
    };
    _ttsAudio.onerror = function() {
      _ttsPlaying = false;
      URL.revokeObjectURL(url);
      browserSpeak(text, null, onEnd);
    };
    _ttsAudio.play();
  })
  .catch(function() {
    _ttsPlaying = false;
    browserSpeak(text, null, onEnd);
  });
}
 
function aiSpeakStop() {
  if (_ttsAudio) {
    try { _ttsAudio.pause(); } catch(e) {}
    _ttsAudio = null;
  }
  _ttsPlaying = false;
  xiStop();
}
 
function openAI() {
  if (!overlayLandmark) return;
  aiLandmark = overlayLandmark;
  aiHistory  = [];
 
  var panel = document.getElementById('aiPanel');
  var msgs  = document.getElementById('aiMessages');
  var label = document.getElementById('askAiLabel');
  var name  = document.getElementById('aiPanelName');
 
  name.textContent  = aiLandmark.name.toUpperCase();
  msgs.innerHTML    = '';
  label.textContent = 'LOADING...';
  panel.classList.add('open');
 
  aiSpeakStop();
 
  var unlock = new Audio();
  unlock.play().catch(function(){});
 
  var mic = document.getElementById('aiMicBtn');
  if (mic) mic.style.display = 'none';
 
  var opening = 'Tell me the single most fascinating thing about ' + aiLandmark.name + '. Then ask what I\'d like to know more about.';
  callAI(opening, true);
}
 
function closeAI() {
  document.getElementById('aiPanel').classList.remove('open');
  document.getElementById('askAiLabel').textContent = 'ASK AI';
  stopMic();
  aiSpeakStop();
  aiHistory  = [];
  aiLandmark = null;
}
 
function sendAI() {
  var input = document.getElementById('aiInput');
  var text  = (input.value || '').trim();
  if (!text) return;
  input.value = '';
  callAI(text, false);
}
 
function callAI(userText, isOpening) {
  var msgs  = document.getElementById('aiMessages');
  var label = document.getElementById('askAiLabel');
  var inp   = document.getElementById('aiInput');
  var snd   = document.getElementById('aiSend');
  var mic   = document.getElementById('aiMicBtn');
 
  if (!isOpening) {
    var userDiv = document.createElement('div');
    userDiv.className   = 'ai-msg user';
    userDiv.textContent = userText;
    msgs.appendChild(userDiv);
    msgs.scrollTop = msgs.scrollHeight;
  }
 
  var loadDiv = document.createElement('div');
  loadDiv.className   = 'ai-msg ai loading';
  loadDiv.textContent = '✦ Thinking…';
  msgs.appendChild(loadDiv);
  msgs.scrollTop = msgs.scrollHeight;
 
  aiHistory.push({ role: 'user', content: userText });
 
  if (inp) inp.disabled = true;
  if (snd) snd.disabled = true;
  if (mic) { mic.disabled = true; mic.style.display = 'none'; }
 
  fetch(VERCEL_URL + '/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages:     aiHistory,
      landmarkName: aiLandmark.name
    })
  })
  .then(function(r) {
    return r.json().catch(function(){ return {}; }).then(function(d) {
      if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
      return d;
    });
  })
  .then(function(data) {
    var text = data.text || 'Sorry, I could not get a response.';
 
    if (msgs.contains(loadDiv)) msgs.removeChild(loadDiv);
 
    var aiDiv = document.createElement('div');
    aiDiv.className   = 'ai-msg ai';
    aiDiv.textContent = text;
    msgs.appendChild(aiDiv);
    msgs.scrollTop = msgs.scrollHeight;
 
    aiHistory.push({ role: 'assistant', content: text });
 
    label.textContent = 'ASK AI';
    if (inp) inp.disabled = false;
    if (snd) snd.disabled = false;
    if (mic) { mic.disabled = false; mic.style.display = 'flex'; }
 
    aiSpeak(text, null);
  })
  .catch(function(e) {
    if (msgs.contains(loadDiv)) msgs.removeChild(loadDiv);
    var errDiv = document.createElement('div');
    errDiv.className   = 'ai-msg ai';
    errDiv.textContent = 'AI error: ' + e.message;
    aiHistory.pop();
    msgs.appendChild(errDiv);
    label.textContent = 'ASK AI';
    if (inp) inp.disabled = false;
    if (snd) snd.disabled = false;
    if (mic) { mic.disabled = false; mic.style.display = 'flex'; }
  });
}
 
// ─────────────────────────────────────────────────────────
// MIC / SPEECH RECOGNITION
// ─────────────────────────────────────────────────────────
function startMic() {
  var unlock = new Audio();
  unlock.play().catch(function(){});
 
  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    alert('Voice input is not supported in this browser. Please type your question.');
    return;
  }
 
  if (aiRecog) return;
 
  var mic = document.getElementById('aiMicBtn');
  var inp = document.getElementById('aiInput');
 
  aiSpeakStop();
 
  aiRecog = new SpeechRecognition();
  aiRecog.lang            = 'en-US';
  aiRecog.interimResults  = true;
  aiRecog.maxAlternatives = 1;
  aiRecog.continuous      = false;
 
  aiRecog.onstart = function() {
    if (mic) mic.classList.add('listening');
  };
 
  aiRecog.onresult = function(e) {
    var transcript = '';
    for (var i = e.resultIndex; i < e.results.length; i++) {
      transcript += e.results[i][0].transcript;
    }
    if (inp) inp.value = transcript;
  };
 
  aiRecog.onend = function() {
    if (mic) mic.classList.remove('listening');
    aiRecog = null;
    var text = inp ? inp.value.trim() : '';
    if (text) {
      inp.value = '';
      callAI(text, false);
    }
  };
 
  aiRecog.onerror = function() {
    if (mic) mic.classList.remove('listening');
    aiRecog = null;
  };
 
  aiRecog.start();
}
 
function stopMic() {
  if (aiRecog) {
    try { aiRecog.stop(); } catch(e) {}
    aiRecog = null;
  }
  var mic = document.getElementById('aiMicBtn');
  if (mic) mic.classList.remove('listening');
}
 
function toggleMic() {
  if (aiRecog) {
    stopMic();
  } else {
    startMic();
  }
}
 
// ─────────────────────────────────────────────────────────
// BUILD CHAT PANEL + POINT THE ASK AI BUTTON AT IT
// (replaces the old openGemini() in app1.js that opened ChatGPT)
// ─────────────────────────────────────────────────────────
function openGemini() { openAI(); }

(function buildAIPanel() {
  if (document.getElementById('aiPanel')) return;
  var style = document.createElement('style');
  style.textContent =
    '#aiPanel{position:fixed;inset:0;z-index:10000;display:none;flex-direction:column;background:#080c14;' +
      'padding:calc(12px + env(safe-area-inset-top,0px)) 14px calc(12px + env(safe-area-inset-bottom,0px));}' +
    '#aiPanel.open{display:flex;}' +
    '#aiHead{display:flex;align-items:center;gap:10px;padding-bottom:10px;}' +
    '#aiPanelName{flex:1;color:#e8c97a;font-family:"Bebas Neue",sans-serif;font-size:20px;letter-spacing:2px;}' +
    '#aiClose{width:40px;height:40px;border-radius:50%;border:1px solid rgba(201,168,76,.4);background:none;color:#e8c97a;font-size:16px;}' +
    '#aiMessages{flex:1;overflow-y:auto;display:flex;flex-direction:column;gap:10px;-webkit-overflow-scrolling:touch;}' +
    '.ai-msg{max-width:88%;padding:11px 14px;border-radius:16px;font-family:"DM Sans",sans-serif;font-size:16px;line-height:1.45;color:#f4ecdc;overflow-wrap:anywhere;}' +
    '.ai-msg.ai{align-self:flex-start;background:rgba(201,168,76,.12);}' +
    '.ai-msg.user{align-self:flex-end;background:rgba(255,255,255,.1);}' +
    '#aiInputWrap{display:flex;gap:8px;align-items:center;padding-top:10px;}' +
    '#aiInput{flex:1;min-width:0;height:48px;border-radius:24px;border:1.5px solid rgba(201,168,76,.4);background:rgba(255,255,255,.05);color:#f4ecdc;padding:0 16px;font-size:16px;outline:none;}' +
    '#aiSend{width:48px;height:48px;border-radius:50%;border:none;background:#c9a84c;color:#1a1408;font-size:20px;}';
  document.head.appendChild(style);
  var p = document.createElement('div');
  p.id = 'aiPanel';
  p.innerHTML =
    '<div id="aiHead"><div id="aiPanelName"></div><button id="aiClose" aria-label="Close">✕</button></div>' +
    '<div id="aiMessages"></div><span id="askAiLabel" hidden></span>' +
    '<div id="aiInputWrap"><input id="aiInput" placeholder="Ask about this place…"><button id="aiSend" aria-label="Send">↑</button></div>';
  document.body.appendChild(p);
  document.getElementById('aiClose').onclick = closeAI;
  document.getElementById('aiSend').onclick = sendAI;
  document.getElementById('aiInput').onkeydown = function(e) { if (e.key === 'Enter') sendAI(); };
})();

// ─────────────────────────────────────────────────────────
// INJECT MIC BUTTON + STYLES
// ─────────────────────────────────────────────────────────
(function injectMic() {
  var style = document.createElement('style');
  style.textContent =
    '#aiMicBtn{' +
      'width:48px;height:48px;border-radius:50%;flex-shrink:0;' +
      'background:linear-gradient(135deg,rgba(201,168,76,.2),rgba(201,168,76,.05));' +
      'border:1.5px solid rgba(201,168,76,.5);' +
      'color:var(--glo);font-size:20px;' +
      'display:none;align-items:center;justify-content:center;' +
      'cursor:pointer;-webkit-appearance:none;transition:all .2s;' +
    '}' +
    '#aiMicBtn:active{transform:scale(.93);}' +
    '#aiMicBtn.listening{' +
      'border-color:rgba(80,200,128,.8);' +
      'background:linear-gradient(135deg,rgba(80,200,128,.25),rgba(80,200,128,.05));' +
      'box-shadow:0 0 0 4px rgba(80,200,128,.15),0 0 16px rgba(80,200,128,.3);' +
      'animation:micPulse 1s ease-in-out infinite;' +
    '}' +
    '@keyframes micPulse{' +
      '0%,100%{box-shadow:0 0 0 4px rgba(80,200,128,.15),0 0 16px rgba(80,200,128,.3);}' +
      '50%{box-shadow:0 0 0 8px rgba(80,200,128,.08),0 0 24px rgba(80,200,128,.5);}' +
    '}';
  document.head.appendChild(style);
 
  var wrap = document.getElementById('aiInputWrap');
  if (wrap) {
    var micBtn = document.createElement('button');
    micBtn.id        = 'aiMicBtn';
    micBtn.innerHTML = '🎙';
    micBtn.onclick   = toggleMic;
    wrap.appendChild(micBtn);
  }
})();
 
// ─────────────────────────────────────────────────────────
// TOP LISTEN BUTTON
// ─────────────────────────────────────────────────────────
function topListen() {
  var lm  = sorted[0];
  if (!lm) { alert('No landmarks loaded yet.'); return; }
  var btn = document.getElementById('listenBtn');
  var lbl = document.getElementById('listenLabel');
  var sub = document.getElementById('listenSub');
 
  if (_ttsPlaying || isSpeaking()) {
    aiSpeakStop();
    btn.classList.remove('speaking');
    lbl.textContent = 'LISTEN';
    sub.textContent = 'Tap to hear nearest landmark';
    return;
  }
 
  lbl.textContent = 'LOADING...';
  sub.textContent = 'Preparing audio';
  btn.classList.add('speaking');
  lbl.textContent = 'STOP';
  sub.textContent = lm.name.toUpperCase().substring(0, 28);
 
  var full      = stripTags(lm.fact);
  var sentences = full.match(/[^.!?]+[.!?]+/g) || [full];
  var short     = sentences.slice(0, 2).join(' ').trim();
  var text      = lm.name + '. ' + short;
 
  aiSpeak(text, function() {
    btn.classList.remove('speaking');
    lbl.textContent = 'LISTEN';
    sub.textContent = 'Tap to hear nearest landmark';
  });
}
 
// ─────────────────────────────────────────────────────────
// OVERLAY
// ─────────────────────────────────────────────────────────
function cardClick(i) {
  if (sorted[i]) openOverlay(i);
}

// Looks up a real, verified photo for the currently-open overlay
// landmark and upgrades from the emoji once it arrives. Guards
// against the user tapping a different landmark before this
// resolves — a stale result should never overwrite a newer overlay.
function loadOverlayPhoto(lm, oImg, oEmoji) {
  if (!lm || lm.lat == null || lm.lon == null || !lm.name) return;

  fetch('https://roadguide-lime.vercel.app/api/landmark-photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ landmarks: [{ id: 0, name: lm.name, lat: lm.lat, lon: lm.lon }] })
  })
    .then(function(response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    })
    .then(function(data) {
      if (overlayLandmark !== lm) return; // a different landmark opened meanwhile
      var photos = Array.isArray(data.photos) ? data.photos : [];
      var match = photos[0];
      if (!match || !match.photoRef) return;

      var photoUrl = 'https://roadguide-lime.vercel.app/api/photo?ref=' + encodeURIComponent(match.photoRef) + '&maxWidth=800';
      var testImg = new Image();
      testImg.onload = function() {
        if (overlayLandmark !== lm) return;
        oImg.src = photoUrl;
        oImg.style.display = 'block';
        oEmoji.style.display = 'none';
      };
      // onerror intentionally does nothing — emoji stays showing.
      testImg.src = photoUrl;
    })
    .catch(function(error) {
      console.error('Overlay photo lookup failed:', error);
    });
}
 
function openOverlay(idx) {
  var lm = sorted[idx];
  if (!lm) return;
  overlayLandmark = lm;
 
  aiSpeakStop();
  resetTopBtn();
 
  var oImg   = document.getElementById('oImg');
  var oEmoji = document.getElementById('oEmoji');
  // Static lm.photo is unreliable (unverified URLs, no runtime
  // fallback if broken) — show the emoji immediately, then upgrade
  // to a real, verified photo via loadOverlayPhoto() below.
  oImg.src             = '';
  oImg.style.display   = 'none';
  oEmoji.style.display = 'flex';
  oEmoji.textContent   = lm.emoji;
  loadOverlayPhoto(lm, oImg, oEmoji);
 
  document.getElementById('otag').textContent  = (lm.cat || '').toUpperCase();
  document.getElementById('oname').textContent = lm.name;
 
  var distHTML = (lm.dist != null)
    ? '<b>' + lm.dist.toFixed(1) + ' miles</b> ' + (lm.dir || '') : '';
  document.getElementById('odist').innerHTML = distHTML + (lm.county ? ' · ' + escHtml(lm.county) : '');
  document.getElementById('ofact').innerHTML = lm.fact
    + '<a class="yt-link" href="https://www.youtube.com/results?search_query='
    + encodeURIComponent(lm.name)
    + '" target="_blank" rel="noopener">&#9654; Watch on YouTube</a>';
 
  var obtn = document.getElementById('olistenBtn');
  obtn.textContent = '🔊 Listen';
  obtn.classList.remove('speaking');
 
  var label = document.getElementById('askAiLabel');
  if (label) label.textContent = 'ASK AI';
 
  document.getElementById('overlay').classList.add('open');
}
 
function closeOverlay(e) {
  if (e && e.target !== document.getElementById('overlay')) return;
  document.getElementById('overlay').classList.remove('open');
  aiSpeakStop();
  document.getElementById('olistenBtn').textContent = '🔊 Listen';
  document.getElementById('olistenBtn').classList.remove('speaking');
  overlayLandmark = null;
}
 
// ─────────────────────────────────────────────────────────
// OVERLAY LISTEN BUTTON
// ─────────────────────────────────────────────────────────
function overlayListen() {
  if (!overlayLandmark) return;
  var btn = document.getElementById('olistenBtn');
 
  if (_ttsPlaying || isSpeaking()) {
    aiSpeakStop();
    btn.textContent = '🔊 Listen';
    btn.classList.remove('speaking');
    return;
  }
 
  btn.textContent = '⏹ Stop';
  btn.classList.add('speaking');
 
  var full      = stripTags(overlayLandmark.fact);
  var sentences = full.match(/[^.!?]+[.!?]+/g) || [full];
  var short     = sentences.slice(0, 2).join(' ').trim();
  var text      = overlayLandmark.name + '. ' + short;
 
  aiSpeak(text, function() {
    btn.textContent = '🔊 Listen';
    btn.classList.remove('speaking');
  });
}
 
// ─────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────
function stripTags(html) {
  return (html || '').replace(/<[^>]+>/g, '');
}
 
function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
 
function setDot(cls) {
  document.getElementById('dot').className = 'dot ' + cls;
}
 
function setMsg(msg) {
  document.getElementById('stmsg').textContent = msg;
}
 
function resetTopBtn() {
  // The top Listen button was removed (superseded by Google Places
  // listings) — these elements no longer exist, so this safely
  // no-ops instead of throwing. openOverlay() calls this
  // unconditionally, so this guard matters for every landmark tap.
  var btn = document.getElementById('listenBtn');
  var lbl = document.getElementById('listenLabel');
  var sub = document.getElementById('listenSub');
  if (btn) btn.classList.remove('speaking');
  if (lbl) lbl.textContent = 'LISTEN';
  if (sub) sub.textContent = 'Tap to hear nearest landmark';
}
 
// ─────────────────────────────────────────────────────────
// TICKETMASTER NEARBY EVENTS
// ─────────────────────────────────────────────────────────
var TM_KEY    = 'DqVsAFXbOTvz3GAscGsYvPW8Wl6dxpI7';
var tmEvents  = [];
var tmLoaded  = false;
var tmLoading = false;
 
var TM_MONTHS = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
var TM_DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
 
function tmDayLabel(dateStr) {
  var p    = dateStr.split('-');
  var d    = new Date(+p[0], +p[1]-1, +p[2]);
  var now  = new Date();
  var t    = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var diff = Math.round((d - t) / 86400000);
  if (diff === 1) return 'TOMORROW  —  ' + TM_MONTHS[d.getMonth()] + ' ' + d.getDate();
  return TM_DAYS[d.getDay()].toUpperCase() + '  —  ' + TM_MONTHS[d.getMonth()] + ' ' + d.getDate();
}
 
function tmFormatHour(timeStr) {
  if (!timeStr) return null;
  var p    = timeStr.split(':');
  var h    = parseInt(p[0], 10);
  var m    = parseInt(p[1], 10);
  var ampm = h >= 12 ? 'PM' : 'AM';
  var h12  = h % 12 || 12;
  var disp = m > 0 ? h12 + ':' + String(m).padStart(2,'0') : String(h12);
  return { hour: disp, ampm: ampm };
}
 
function setEventsMsg(msg) {
  var pane = document.getElementById('eventsPane');
  if (!pane) return;
  pane.innerHTML = '<div class="ev-msg">' + msg + '</div>';
}
 
function loadEvents() {
  if (tmLoading) return;
  if (tmLoaded)  { renderTMEvents(); return; }
  if (!userLat) {
    setEventsMsg('Waiting for your location…');
    var t = setInterval(function() {
      if (userLat) { clearInterval(t); loadEvents(); }
    }, 1500);
    return;
  }
  tmLoading = true;
  setEventsMsg('Searching for upcoming events near you…');
 
  var now   = new Date();
  var start = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  var end   = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
 
  function pad(n) { return String(n).padStart(2,'0'); }
  function tmDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate()) + 'T00:00:00Z';
  }
 
  var url = 'https://app.ticketmaster.com/discovery/v2/events.json'
          + '?apikey='        + TM_KEY
          + '&latlong='       + userLat + ',' + userLon
          + '&radius=30&unit=miles'
          + '&startDateTime=' + tmDate(start)
          + '&endDateTime='   + tmDate(end)
          + '&size=50&sort=date,asc';
 
  fetch(url)
    .then(function(r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function(data) {
      tmLoading = false;
      tmLoaded  = true;
      tmEvents  = (data._embedded && data._embedded.events) || [];
      renderTMEvents();
    })
    .catch(function(e) {
      tmLoading = false;
      setEventsMsg('Could not load events — ' + e.message);
    });
}
 
function renderTMEvents() {
  var pane = document.getElementById('eventsPane');
  if (!pane) return;
 
  if (!tmEvents.length) {
    setEventsMsg('No events found within 30 miles in the next 2 weeks.');
    return;
  }
 
  var groups = {}, order = [];
  tmEvents.forEach(function(ev) {
    var d = (ev.dates && ev.dates.start && ev.dates.start.localDate) || 'unknown';
    if (!groups[d]) { groups[d] = []; order.push(d); }
    groups[d].push(ev);
  });
 
  var html = '';
  order.forEach(function(dateStr) {
    html += '<div class="day-header">' + tmDayLabel(dateStr) + '</div>';
    groups[dateStr].forEach(function(ev) {
      var timeStr   = (ev.dates && ev.dates.start && ev.dates.start.localTime) || '';
      var tObj      = timeStr ? tmFormatHour(timeStr) : null;
      var venue     = (ev._embedded && ev._embedded.venues && ev._embedded.venues[0]) || {};
      var venueName = venue.name || '';
      var vLat      = venue.location ? parseFloat(venue.location.latitude)  : null;
      var vLon      = venue.location ? parseFloat(venue.location.longitude) : null;
      var miles     = (userLat && vLat) ? haversine(userLat, userLon, vLat, vLon).toFixed(1) + ' mi' : '';
      var seg       = (ev.classifications && ev.classifications[0] && ev.classifications[0].segment) ? ev.classifications[0].segment.name : '';
      var genre     = (ev.classifications && ev.classifications[0] && ev.classifications[0].genre)   ? ev.classifications[0].genre.name   : '';
      var cat       = (genre && genre !== 'Undefined') ? genre : seg;
      var evUrl     = ev.url || '#';
 
      var timeHTML = tObj
        ? '<div class="ev-hour">' + tObj.hour + '</div><div class="ev-ampm">' + tObj.ampm + '</div>'
        : '<div class="ev-tbd">TIME<br>TBA</div>';
 
      html += '<a class="ev-card" href="' + escHtml(evUrl) + '" target="_blank" rel="noopener">'
            + '<div class="ev-time-col">' + timeHTML + '</div>'
            + '<div class="ev-info">'
            + '<div class="ev-name">'  + escHtml(ev.name)   + '</div>'
            + '<div class="ev-venue">' + escHtml(venueName) + '</div>'
            + '<div class="ev-meta">'
            + (cat   ? '<span class="ev-cat">'  + escHtml(cat)  + '</span>' : '')
            + (miles ? '<span class="ev-dist">' + miles + '</span>' : '')
            + '</div></div></a>';
    });
  });
 
  pane.innerHTML = html;
}
 
// ─────────────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────────────
sortAndRender();
startGPS();
