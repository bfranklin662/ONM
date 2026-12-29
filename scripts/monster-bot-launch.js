(function(root){
  "use strict";
  const audio=typeof Audio==="function"?new Audio():null;
  if(audio){audio.preload="auto";audio.playsInline=true;}
  let launchRecognition=null, launchCueTimer=null, originalAudioSessionType;
  let frame=null, context=null, screenLock=null, screenLockRequest=null;
  let announcedSource=null,opening=false,generation=0;
  // Actual silence: do not loop the announcement at volume zero to prime audio.
  // Some media implementations don't honour per-element volume changes.
  const SILENCE="data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  function prime({silent=true}={}){
    const AudioContext=root.AudioContext||root.webkitAudioContext;
    try{if(AudioContext){context ||= new AudioContext();context.resume()?.catch(()=>{});}}catch{}
    if(audio&&silent){audio.pause();audio.src=SILENCE;audio.volume=1;audio.loop=true;try{audio.play()?.catch(()=>{});}catch{}}
  }
  function clearLaunchVoice(){
    const launch=launchRecognition;
    launchRecognition=null;
    try{launch?.recognition.abort();}catch{}
  }
  function prefersVoice(){
    try{return root.localStorage.getItem("onm-monster-bot-voice")==="1";}catch{return false;}
  }
  function setAudioSessionType(type){
    try{
      const session=root.navigator?.audioSession;
      if(!session)return;
      originalAudioSessionType??=session.type;
      if(session.type!==type)session.type=type;
    }catch{/* Some Safari versions restrict audio session changes. */}
  }
  function setVoiceAudioSession(source,type){
    if(frame?.contentWindow!==source)return false;
    setAudioSessionType(type);
    return true;
  }
  function restoreAudioSession(){
    if(originalAudioSessionType===undefined)return;
    setAudioSessionType(originalAudioSessionType);
    originalAudioSessionType=undefined;
  }
  function playLaunchCue(id){
    setAudioSessionType("playback");
    if(!audio){primeVoice();return;}
    let completed=false;
    function finished(){
      if(completed||id!==generation||launchCueTimer===null)return;
      completed=true;
      // Keep the recogniser closed until iOS has finished playing the spoken tail.
      stop();
      launchCueTimer=setTimeout(()=>{
        launchCueTimer=null;
        if(id===generation)primeVoice();
      },250);
    }
    audio.pause();audio.loop=false;
    audio.src=root.ONMNickAudio?.source("game-on.mp3")||"audio/darts/game-on.mp3";
    audio.onended=audio.onerror=finished;
    launchCueTimer=setTimeout(finished,4500);
    try{audio.play()?.catch(finished);}catch{finished();}
  }
  function primeVoice(){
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
      setAudioSessionType("play-and-record");
      recognition.start();
    }catch{clearLaunchVoice();}
  }
  async function keepScreenAwake(){
    if(!frame||document.visibilityState==="hidden"||screenLockRequest||
      (screenLock&&!screenLock.released)||!root.navigator?.wakeLock)return;
    const currentFrame=frame;
    const request=root.navigator.wakeLock.request("screen");
    screenLockRequest=request;
    try{
      const lock=await request;
      if(frame!==currentFrame||document.visibilityState==="hidden"){await lock.release();return;}
      screenLock=lock;
      lock.addEventListener("release",()=>{if(screenLock===lock)screenLock=null;});
    }catch{/* Safari may decline the lock when the page or device cannot stay awake. */}
    finally{if(screenLockRequest===request)screenLockRequest=null;}
  }
  function releaseScreenLock(){
    const lock=screenLock;
    screenLock=null;screenLockRequest=null;
    lock?.release()?.catch(()=>{});
  }
  function open(url,wait){
    const target=new URL(url,root.location.href);
    if(target.origin!==root.location.origin||!target.pathname.endsWith("/dart-scorer.html"))return;
    if(opening)return;
    opening=true;const id=++generation;clearLaunchVoice();const voice=prefersVoice();prime({silent:!voice});if(voice)playLaunchCue(id);
    const mount=()=>{
    if(id!==generation)return;
    frame?.remove();
    announcedSource=null;
    frame=document.createElement("iframe");frame.title="Monster Bot Game";
    frame.allow="autoplay; fullscreen; screen-wake-lock; microphone";
    if(target.searchParams.get("casual")==="1")frame.allow+="; camera";frame.allowFullscreen=true;
    frame.style.cssText="position:fixed;inset:0;width:100%;height:100%;border:0;z-index:19000;background:#080f17";
    // Keep the branded splash until the scorer explicitly reports readiness.
    frame.src=target.href;document.body.appendChild(frame);
    void keepScreenAwake();
    document.body.style.overflow="hidden";
    };
    if(wait)Promise.resolve(wait).then(mount,()=>{if(id===generation){opening=false;clearLaunchVoice();stop();}});
    else mount();
  }
  function ready(source,silent=false){
    if(!frame||frame.contentWindow!==source)return false;
    if(announcedSource===source)return true;
    announcedSource=source;opening=false;
    void keepScreenAwake();
    const splash=document.getElementById("botLaunchSplash");if(splash)splash.hidden=true;
    if(launchCueTimer===null)stop();
    if(!silent)clearLaunchVoice();
    return true;
  }
  function celebrate(dialog){
    if(!dialog||root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    for(let i=0;i<42;i++){
      const spark=document.createElement("span");spark.className="botUnlockSpark";spark.setAttribute("aria-hidden","true");
      const angle=Math.PI*2*i/14,distance=70+Math.random()*100;
      spark.style.setProperty("--x",`${Math.cos(angle)*distance}px`);spark.style.setProperty("--y",`${Math.sin(angle)*distance}px`);
      spark.style.setProperty("--delay",`${Math.floor(i/14)*.35}s`);spark.style.setProperty("--spark-color",["#ffd740","#67e0bd","#fff"][i%3]);
      dialog.appendChild(spark);setTimeout(()=>spark.remove(),2000);
    }
  }
  function close(){releaseScreenLock();++generation;opening=false;announcedSource=null;clearLaunchVoice();stop();frame?.remove();frame=null;restoreAudioSession();document.body.style.overflow="";}
  function stop(){
    clearTimeout(launchCueTimer);launchCueTimer=null;
    if(audio){audio.onended=audio.onerror=null;audio.pause();audio.loop=false;}
  }
  function resetAnnouncement(source){if(frame?.contentWindow===source){stop();announcedSource=null;try{context?.resume()?.catch(()=>{});}catch{}}}
  function start(done){done(false);}
  function prepareRestart(source){if(frame?.contentWindow===source){announcedSource=null;prime();}}
  function takeVoice(source){
    if(frame?.contentWindow!==source)return null;
    const launch=launchRecognition;
    launchRecognition=null;
    if(launch)launch.recognition.onend=launch.recognition.onerror=null;
    return launch;
  }
  function voiceHost(source){return frame?.contentWindow===source ? root : null;}
  function voiceContext(source){return frame?.contentWindow===source ? context : null;}
  function voiceAudio(source){return frame?.contentWindow===source && announcedSource===source ? audio : null;}
  document.addEventListener?.("visibilitychange",keepScreenAwake);
  root.addEventListener?.("pageshow",keepScreenAwake);
  root.ONMBotLaunch={start,open,ready,takeVoice,voiceHost,voiceContext,voiceAudio,setVoiceAudioSession,celebrate,stop,close,resetAnnouncement,prepareRestart,isPlaying:()=>launchCueTimer!==null};
})(typeof window!=="undefined"?window:globalThis);
