(function(root){
  "use strict";
  const GAME_ON="audio/darts/bot-start.m4a?v=20261031-soft-chime";
  const audio=typeof Audio==="function"?new Audio(GAME_ON):null;
  if(audio){audio.preload="auto";audio.playsInline=true;}
  let busy=false, launchRecognition=null;
  let frame=null, context=null;
  let announcedSource=null,opening=false,generation=0;
  // Actual silence: do not loop the announcement at volume zero to prime audio.
  // Some media implementations don't honour per-element volume changes.
  const SILENCE="data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  function prime(){
    const AudioContext=root.AudioContext||root.webkitAudioContext;
    try{if(AudioContext){context ||= new AudioContext();context.resume()?.catch(()=>{});}}catch{}
    if(audio){audio.pause();audio.src=SILENCE;audio.volume=1;audio.loop=true;try{audio.play()?.catch(()=>{});}catch{}}
  }
  function tone(frequency,start,duration){
    if(!context)return;
    const oscillator=context.createOscillator(),gain=context.createGain();
    oscillator.type="sine";oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(0, start);gain.gain.linearRampToValueAtTime(.12,start+.015);gain.gain.exponentialRampToValueAtTime(.001,start+duration);
    oscillator.connect(gain);gain.connect(context.destination);oscillator.start(start);oscillator.stop(start+duration+.02);
  }
  function clearLaunchVoice(){
    const launch=launchRecognition;
    launchRecognition=null;
    try{launch?.recognition.abort();}catch{}
  }
  function primeVoice(){
    let preferred=false;
    try{preferred=root.localStorage.getItem("onm-monster-bot-voice")==="1";}catch{}
    if(!preferred)return;
    const Recognition=root.SpeechRecognition||root.webkitSpeechRecognition;
    if(!Recognition)return;
    try{
      const recognition=new Recognition();
      const launch={recognition,started:false,capturing:false};
      launchRecognition=launch;
      recognition.lang="en-GB";
      recognition.interimResults=true;
      recognition.maxAlternatives=3;
      recognition.onstart=()=>{launch.started=true;};
      recognition.onaudiostart=()=>{launch.capturing=true;};
      recognition.onend=recognition.onerror=()=>{
        if(launchRecognition===launch)clearLaunchVoice();
      };
      recognition.start();
    }catch{clearLaunchVoice();}
  }
  function open(url,wait){
    const target=new URL(url,root.location.href);
    if(target.origin!==root.location.origin||!target.pathname.endsWith("/dart-scorer.html"))return;
    if(opening)return;
    opening=true;const id=++generation;clearLaunchVoice();prime();primeVoice();
    const mount=()=>{
    if(id!==generation)return;
    frame?.remove();
    announcedSource=null;
    frame=document.createElement("iframe");frame.title="Monster Bot Game";
    frame.allow="autoplay; fullscreen; screen-wake-lock; microphone";frame.allowFullscreen=true;
    frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:19000;background:#080f17";
    // Keep the branded splash until the scorer explicitly reports readiness.
    frame.src=target.href;document.body.appendChild(frame);
    document.body.style.overflow="hidden";
    };
    if(wait)Promise.resolve(wait).then(mount,()=>{if(id===generation){opening=false;clearLaunchVoice();stop();}});
    else mount();
  }
  function ready(source,silent=false){
    if(!frame||frame.contentWindow!==source)return false;
    if(announcedSource===source)return true;
    announcedSource=source;opening=false;
    const splash=document.getElementById("botLaunchSplash");if(splash)splash.hidden=true;
    if(silent){stop();return true;}
    clearLaunchVoice();
    // The gentle chime is in the same clip as Game on, keeping both in sync.
    if(audio){audio.loop=false;audio.pause();audio.src=GAME_ON;audio.currentTime=0;audio.volume=1;
      try{audio.play()?.catch(()=>{});}catch{}
    }
    return true;
  }
  function celebrate(dialog){
    try{context?.resume()?.catch(()=>{});if(context)[523.25,659.25,783.99,1046.5].forEach((note,i)=>tone(note,context.currentTime+i*.12,.28));}catch{}
    if(!dialog||root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    for(let i=0;i<42;i++){
      const spark=document.createElement("span");spark.className="botUnlockSpark";spark.setAttribute("aria-hidden","true");
      const angle=Math.PI*2*i/14,distance=70+Math.random()*100;
      spark.style.setProperty("--x",`${Math.cos(angle)*distance}px`);spark.style.setProperty("--y",`${Math.sin(angle)*distance}px`);
      spark.style.setProperty("--delay",`${Math.floor(i/14)*.35}s`);spark.style.setProperty("--spark-color",["#ffd740","#67e0bd","#fff"][i%3]);
      dialog.appendChild(spark);setTimeout(()=>spark.remove(),2000);
    }
  }
  function close(){++generation;opening=false;announcedSource=null;clearLaunchVoice();stop();frame?.remove();frame=null;document.body.style.overflow="";}
  function stop(){if(audio){audio.pause();audio.loop=false;}}
  function resetAnnouncement(source){if(frame?.contentWindow===source){stop();announcedSource=null;try{context?.resume()?.catch(()=>{});}catch{}}}
  function start(done){
    if(busy)return;
    if(!audio){done(false);return;}
    busy=true;
    let finished=false;
    const finish=played=>{
      if(finished)return;
      finished=true;busy=false;clearTimeout(watchdog);
      audio.onended=null;audio.onerror=null;audio.pause();
      done(played);
    };
    const watchdog=setTimeout(()=>finish(false),6000);
    audio.onended=()=>finish(true);audio.onerror=()=>finish(false);
    audio.loop=false;audio.src=GAME_ON;audio.currentTime=0;audio.volume=1;
    // This call must stay synchronous inside the user's Play/Restart click.
    try{audio.play()?.catch(()=>finish(false));}catch{finish(false);}
  }
  function prepareRestart(source){if(frame?.contentWindow===source){announcedSource=null;prime();}}
  function takeVoice(source){
    if(frame?.contentWindow!==source)return null;
    const launch=launchRecognition;
    launchRecognition=null;
    if(launch)launch.recognition.onend=launch.recognition.onerror=null;
    return launch;
  }
  function voiceHost(source){return frame?.contentWindow===source ? root : null;}
  function voiceAudio(source){return frame?.contentWindow===source && announcedSource===source ? audio : null;}
  root.ONMBotLaunch={start,open,ready,takeVoice,voiceHost,voiceAudio,celebrate,stop,close,resetAnnouncement,prepareRestart,isPlaying:()=>Boolean(audio&&!audio.paused&&audio.src.includes("/bot-start.m4a"))};
})(typeof window!=="undefined"?window:globalThis);
