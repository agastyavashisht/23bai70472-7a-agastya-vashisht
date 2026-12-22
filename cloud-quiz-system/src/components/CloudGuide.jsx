import {useEffect, useRef, useState, useId} from "react";
import { Link } from "react-router-dom";
import { FiCpu, FiClock, FiBarChart2, FiEye, FiEyeOff, FiSun, FiMoon, FiArrowUpRight, FiPause, FiPlay } from "react-icons/fi";
import EdCue from "./EdCue";
import "../styles/login-sage.css";

export function Field({label,type="text",onChange,...props}) {
  const id=useId();
  const [visible,setVisible]=useState(false);
  const secret=type==="password";
  return <div className="cq-field">
    <label htmlFor={id}>{label}</label>
    <div>
      <input id={id} type={visible ? "text" : type} data-secret={secret || undefined}
        required {...props} onChange={event=>onChange(event.target.value)}/>
      {secret && <button type="button" aria-label={visible?"Hide password":"Show password"}
        onMouseDown={event=>event.preventDefault()} onClick={()=>setVisible(!visible)}>
        {visible?<FiEyeOff/>:<FiEye/>}
      </button>}
    </div>
  </div>
}

const gestureDuration = 1250;

export function Mascot({cover,joy,paused,light,shyAt=null}) {
  const canvas=useRef(null);
  const handPosition=useRef(0);
  useEffect(()=>{
    const cloud=canvas.current;
    const c=cloud.getContext("2d");
    c.setTransform(3,0,0,3,0,0);
    let x=0,y=0,dx=0,dy=0,hide=handPosition.current;
    function oval(a,b,w,h,color){
      c.beginPath();c.ellipse(a,b,w,h,0,0,Math.PI*2);c.fillStyle=color;c.fill()
    }
    function line(color,width){c.lineWidth=width;c.strokeStyle=color;c.lineCap='round';c.stroke()}
    function grad(top,bottom,start,end){
      const g=c.createLinearGradient(0,top,0,bottom)
      g.addColorStop(0,start);g.addColorStop(1,end);return g
    }
    function heart(a,b,scale,angle){
      c.save()
      c.translate(a,b)
      c.rotate(angle)
      c.scale(scale,scale)
      c.beginPath();c.moveTo(0,7)
      c.bezierCurveTo(-13,-1,-5,-10,0,-4)
      c.bezierCurveTo(5,-10,13,-1,0,7)
      c.fillStyle=light?'#df6780':'#ffa0b4';c.fill()
      c.restore()
    }
    function hand(side,shy){
      c.save()
      const cheeks=shy*(1-hide)
      c.translate(110+side*(50-28*hide-10*cheeks),129-41*hide-20*cheeks)
      c.rotate(side*(.12-.42*hide-.58*cheeks))
      c.shadowColor='#1b285444';c.shadowBlur=12;c.shadowOffsetY=6
      c.beginPath();c.moveTo(-17,2)
      c.bezierCurveTo(-21,-11,-13,-18,-8,-14)
      c.bezierCurveTo(-6,-23,4,-22,6,-15)
      c.bezierCurveTo(15,-21,20,-7,17,3)
      c.bezierCurveTo(15,22,-15,22,-17,2)
      c.fillStyle=grad(-12,18,'white',light ? '#c4d9cf' : '#c4d5f2');c.fill()
      c.restore()
    }
    function draw(t,progress){
      // Lift the hands quickly, hold the smile, then ease back to the resting pose.
      const ramp=Math.max(0,Math.min(1,progress/.14,(1-progress)/.29))
      const shy=ramp*ramp*(3-2*ramp)
      const hop=shy*Math.sin(progress*Math.PI*4)*Math.exp(-3*progress)
      c.clearRect(0,0,220,158)
      c.save()
      c.translate(110,85+3*Math.sin(t*2)-8*hop)
      c.rotate(.085*shy-.045*hop)
      c.translate(-110,-85)
      c.beginPath();c.moveTo(53,123)
      c.bezierCurveTo(8,123,7,65,47,62)
      c.bezierCurveTo(55,40,73,43,81,46)
      c.bezierCurveTo(104,12,155,29,158,63)
      c.bezierCurveTo(207,56,212,122,168,123)
      c.bezierCurveTo(146,130,74,129,53,123)
      const fill=grad(54,130,'#ffffff',light ? '#c1d8cc' : '#bfcef0')
      fill.addColorStop(.56,'#fafbf5');c.fillStyle=fill;c.fill()
      c.save();c.translate(79,33-3*hop);c.rotate(-.29+.04*x-.09*hop)
      c.fillStyle=light ? '#17392f' : '#172c4c';c.beginPath();c.roundRect(-24,-1,48,18,5);c.fill()
      c.beginPath();c.moveTo(-43,0);c.lineTo(0,-16);c.lineTo(43,0);c.lineTo(0,13);c.closePath()
      c.fillStyle=light ? '#286154' : '#284e85';c.fill();line(light ? '#558876' : '#82a8df',1)
      c.beginPath();c.moveTo(0,0);c.lineTo(-34,2);c.lineTo(-39,20);line('#ffcc69',2)
      oval(0,0,4,2,'#ffdb8c');oval(-39,23,3,6,'#ffce68');c.restore()
      c.save();c.translate(110+x*6*(1-hide)*(1-shy),85+y*4*(1-hide)*(1-shy)+3*shy)
      for(const side of [-1,1]){
        oval(side*(34-6*shy),10-2*shy,8+3*shy,4+2*shy,'#ffadbdad')
        if(shy>0){
          c.save();c.globalAlpha=shy
          oval(side*28,8,10,5,'#ff879d')
          for(const offset of [-4,0,4]){
            c.beginPath();c.moveTo(side*28+offset-1,9);c.lineTo(side*28+offset+1,6);line('#ffced5',1.3)
          }
          c.restore()
        }
        const a=side*21
        if(hide>.62){
          c.beginPath();c.moveTo(a-6,0);c.quadraticCurveTo(a,6,a+6,0);line('#203630',3)
        }else if(shy>.28){
          c.beginPath();c.moveTo(a-7,1);c.quadraticCurveTo(a,-10*shy,a+7,1);line('#203630',3.5)
        }else{
          oval(a,0,7.7,10,'#284039');oval(a+x*2,y*3,5,6.5,'#142d29')
          oval(a+x*2-1.6,y*3-3,2.2,2.2,'white')
        }
      }
      const smile=6+3*shy
      c.beginPath();c.moveTo(-smile,8);c.quadraticCurveTo(0,joy?22:16+12*shy,smile,8)
      if(shy>.28){
        c.quadraticCurveTo(0,11,-smile,8);c.fillStyle='#203630';c.fill()
      }
      line('#203630',2.7)
      if(shy>.28)oval(0,10+6*shy,4*shy,1.8*shy,'#ff98a9')
      c.restore();hand(-1,shy);hand(1,shy);c.restore()
      if(shy>0){
        heart(26-8*progress,62-25*progress,shy*.88,-.32)
        heart(177+8*progress,57-29*progress,shy*1.03,.28)
      }
    }
    
    function look(a,b) {
      const rect=cloud.getBoundingClientRect();
      dx=Math.tanh((a-rect.left-rect.width/2)/160);
      dy=Math.tanh((b-rect.top-rect.height/2)/110);
    }
    function follow(event){look(event.clientX,event.clientY)}
    function read(event){
      if(!event.target.matches("input:not([data-secret])"))return;
      const box=event.target.getBoundingClientRect();
      look(box.left+Math.min(box.width,16+event.target.value.length*8),box.top);
    }
    let frame;
    function animate(now){
      const speed=paused?1:.22;
      hide+=(Number(cover)-hide)*speed;
      handPosition.current=hide;
      x+=(dx-x)*speed;
      y+=(dy-y)*speed;
      const progress=shyAt===null||paused||cover?0:Math.min(1,Math.max(0,(now-shyAt)/gestureDuration));
      draw(paused?0:now/1000,progress);
      if(!paused)frame=requestAnimationFrame(animate);
    }
    animate(performance.now());
    window.addEventListener("pointermove",follow);
    window.addEventListener("input",read);
    return ()=>{
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove",follow);
      window.removeEventListener("input",read);
    };
  },[cover,joy,paused,light,shyAt]);
  return <canvas ref={canvas} width="660" height="474" aria-label="EdCue cloud mascot"/>;
}

export default function AuthLayout({children,title,subtitle,signup,verified,busy,onTry,loginTo="/"}){
  const [light,setLight]=useState(()=>localStorage.getItem("cloudQuizAuthTheme")!=="dark");
  const [paused,setPaused]=useState(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [field,setField]=useState("");
  const [cover, setCover] = useState(false);
  const revealTimer = useRef(null);
  const [shyAt,setShyAt]=useState(null);
  const gestureTimer=useRef(null);

  useEffect(() => () => {
    clearTimeout(revealTimer.current);
    clearTimeout(gestureTimer.current);
  }, []);

  function greet(event){
    if(signup)return;
    stopTyping();
    clearTimeout(gestureTimer.current);
    setShyAt(event.timeStamp);
    gestureTimer.current=setTimeout(()=>setShyAt(null),gestureDuration);
  }

  function stopTyping() {
    clearTimeout(revealTimer.current);
    setCover(false);
  }

  function handleInput(event) {
    if(shyAt!==null){
      clearTimeout(gestureTimer.current);
      setShyAt(null);
    }
    if (!event.target.matches("input[data-secret]")) return;
    clearTimeout(revealTimer.current);
    setCover(true);
    revealTimer.current = setTimeout(() => setCover(false), 800);
  }

  let message=signup?"Let’s get you set up!":"Ready when you are!";
  if(field==="name")message="Nice to meet you!";
  if(field==="email")message="I’m following along!";
  if(shyAt!==null)message="You’ve got this!";
  if(cover)message="No peeking, I promise!";
  if(busy)message="Welcome back!";
  if(verified)message="Check your inbox!";
  function changeTheme(){
    localStorage.setItem("cloudQuizAuthTheme",light?"dark":"light");
    setLight(!light);
  }
  return <div className={light?"cq cq-light":"cq"}>
    <header>
      <Link to="/" className="cq-logo"><EdCue withName/></Link>
      <button type="button" aria-label={paused?"Play motion":"Pause motion"} title={paused?"Play motion":"Pause motion"} onClick={()=>setPaused(!paused)}>{paused?<FiPlay/>:<FiPause/>}</button>
      <button type="button" className="cq-toggle" onClick={changeTheme} aria-label={light?"Dark mode":"Light mode"}>{light?<FiMoon/>:<FiSun/>}<span>{light?"Dark mode":"Light mode"}</span></button>
      <>{signup ? <Link className="cq-action" to={loginTo}>Sign in<FiArrowUpRight/></Link> : <button type="button" className="cq-try" onClick={onTry} disabled={busy} title="Explore a sample college without an account">Try now <FiArrowUpRight aria-hidden="true"/></button>}</>
    </header>
    <main>
      <section className="cq-intro">
        <div className="cq-copy">
          <small>Assessments for education</small>
          <h1>{signup?"Join EdCue.":"Create quizzes."}<br/>{signup?"Learn together. ":"Take exams. "}<em>Track progress.</em></h1>
          <p>Build exams from your syllabus, manage classes across departments and review results in one place.</p>
        </div>
        <div className="cq-art">
          <Mascot cover={cover} joy={verified} paused={paused} light={light} shyAt={shyAt}/>
          <span>{message}</span>
        </div>
        <div className="cq-features"><span><FiCpu/>AI quiz generator</span><span><FiClock/>Timed exams</span><span><FiBarChart2/>Score reports</span></div>
      </section>
      <section className="cq-panel" onInput={handleInput}
        onSubmitCapture={greet}
        onInvalidCapture={greet}
        onFocus={event=>setField(event.target.dataset.secret?"secret":event.target.autocomplete)}
        onBlur={() => { stopTyping(); setField(""); }}>
        <div><h2>{title}</h2><p>{subtitle}</p></div>
        {children}
      </section>
    </main>
  </div>
}
