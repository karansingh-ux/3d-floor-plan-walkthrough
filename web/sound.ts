export function ambience(){
  let audio:AudioContext|undefined;
  let volume:GainNode|undefined;
  let wind:GainNode|undefined;
  let fan:GainNode|undefined;
  let street:BiquadFilterNode|undefined;
  let enabled=false;
  let stepBuffer:AudioBuffer|undefined;
  let night=0;
  function initialize(){
    audio=new AudioContext();
    const ctx=audio;
    volume=ctx.createGain();
    volume.gain.value=0;
    volume.connect(ctx.destination);
    const loop=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
    const audioData=loop.getChannelData(0);
    let smooth=0;
    let seed=47642;
    const random=()=>{
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296*2-1;
    };
    for(let i=0;i<audioData.length;i++){
      smooth=smooth*.942+random()*.058;
      audioData[i]=smooth;
    }
    const windSource=ctx.createBufferSource();
    windSource.buffer=loop;
    windSource.loop=true;
    wind=ctx.createGain();
    wind.gain.value=.09;
    street=ctx.createBiquadFilter();
    street.type='lowpass';
    street.frequency.value=455;
    windSource.connect(street).connect(wind).connect(volume);
    windSource.start();
    const motor=ctx.createOscillator();
    motor.frequency.value=57;
    motor.type='sine';
    fan=ctx.createGain();
    fan.gain.value=.0003;
    motor.connect(fan).connect(volume);
    motor.start();
    stepBuffer=ctx.createBuffer(1,Math.round(ctx.sampleRate*.19),ctx.sampleRate);
    const samples=stepBuffer.getChannelData(0);
    let cushion=0;
    for(let i=0;i<samples.length;i++){
      const t=i/ctx.sampleRate;
      cushion=cushion*.53+random()*.47;
      const heel=(Math.sin(2*Math.PI*88*t)*.38+cushion*.31)*Math.exp(-t*29)*Math.min(1,t*550);
      const toe=cushion*.24*Math.exp(-Math.max(0,t-.058)*43)*Math.min(1,Math.max(0,t-.058)*440);
      samples[i]=heel+toe;
    }
  }
  async function toggle(){
    try{
      if(!audio)initialize();
      await audio!.resume();
      enabled=!enabled;
      volume!.gain.setTargetAtTime(enabled?.68:0,audio!.currentTime,.12);
      return enabled;
    }catch{return false;}
  }
  function update(outdoors:boolean,phase:number,t:number){
    night=phase;
    if(!enabled||!audio)return;
    const breeze=.77+Math.sin(t*.71)*.18+Math.sin(t*1.12)*.05;
    wind!.gain.setTargetAtTime((outdoors?.31:.088)*breeze*(1-.24*night),audio.currentTime,.14);
    street!.frequency.setTargetAtTime(outdoors?910:290,audio.currentTime,.2);
    fan!.gain.setTargetAtTime(outdoors?.00035:.003,audio.currentTime,.21);
  }
  function footfall(outdoors:boolean){
    if(!enabled||!audio||!stepBuffer)return;
    const step=audio.createBufferSource();
    step.buffer=stepBuffer;
    step.playbackRate.value=.92+Math.random()*.20;
    const tone=audio.createBiquadFilter();
    tone.type='lowpass';
    tone.frequency.value=outdoors?1450:950;
    const envelope=audio.createGain();
    envelope.gain.value=outdoors?.074:.061;
    step.connect(tone).connect(envelope).connect(volume!);
    step.onended=()=>{step.disconnect();tone.disconnect();envelope.disconnect();};
    step.start();
  }
  return {toggle,update,footfall};
}
