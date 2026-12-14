import {useEffect, useRef, useState, useId} from "react";
import { Link } from "react-router-dom";
import { FiCloud, FiCheck, FiCpu, FiClock, FiBarChart2, FiEye, FiEyeOff, FiSun, FiMoon, FiArrowUpRight, FiPause, FiPlay } from "react-icons/fi";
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

export function Mascot({cover,joy,paused,light}) {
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
    function hand(side){
      c.save()
      c.translate(110+side*(50-28*hide),129-41*hide)
      c.rotate(side*(.12-.42*hide))
      c.shadowColor='#1b285444';c.shadowBlur=12;c.shadowOffsetY=6
      c.beginPath();c.moveTo(-17,2)
      c.bezierCurveTo(-21,-11,-13,-18,-8,-14)
      c.bezierCurveTo(-6,-23,4,-22,6,-15)
      c.bezierCurveTo(15,-21,20,-7,17,3)
      c.bezierCurveTo(15,22,-15,22,-17,2)
      c.fillStyle=grad(-12,18,'white',light ? '#c4d9cf' : '#c4d5f2');c.fill()
      c.restore()
    }
    function draw(t){
      c.clearRect(0,0,220,158)
      c.save()
      c.translate(0,3*Math.sin(t*2))
      c.beginPath();c.moveTo(53,123)
      c.bezierCurveTo(8,123,7,65,47,62)
      c.bezierCurveTo(55,40,73,43,81,46)
      c.bezierCurveTo(104,12,155,29,158,63)
      c.bezierCurveTo(207,56,212,122,168,123)
      c.bezierCurveTo(146,130,74,129,53,123)
      const fill=grad(54,130,'#ffffff',light ? '#c1d8cc' : '#bfcef0')
      fill.addColorStop(.56,'#fafbf5');c.fillStyle=fill;c.fill()
      c.save();c.translate(79,33);c.rotate(-.29+.04*x)
      c.fillStyle=light ? '#17392f' : '#172c4c';c.beginPath();c.roundRect(-24,-1,48,18,5);c.fill()
      c.beginPath();c.moveTo(-43,0);c.lineTo(0,-16);c.lineTo(43,0);c.lineTo(0,13);c.closePath()
      c.fillStyle=light ? '#286154' : '#284e85';c.fill();line(light ? '#558876' : '#82a8df',1)
      c.beginPath();c.moveTo(0,0);c.lineTo(-34,2);c.lineTo(-39,20);line('#ffcc69',2)
      oval(0,0,4,2,'#ffdb8c');oval(-39,23,3,6,'#ffce68');c.restore()
      c.save();c.translate(110+x*6*(1-hide),85+y*4*(1-hide))
      for(const side of [-1,1]){
        oval(side*34,10,8,4,'#ffadbdad')
        const a=side*21
        if(hide>.62){
          c.beginPath();c.moveTo(a-6,0);c.quadraticCurveTo(a,6,a+6,0);line('#203630',3)
        }else{
          oval(a,0,7.7,10,'#284039');oval(a+x*2,y*3,5,6.5,'#142d29')
          oval(a+x*2-1.6,y*3-3,2.2,2.2,'white')
        }
      }
      c.beginPath();c.moveTo(-6,8);c.quadraticCurveTo(0,joy?22:16,6,8);line('#203630',2.7)
      c.restore();hand(-1);hand(1);c.restore()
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
      draw(paused?0:now/1000);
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
  },[cover,joy,paused,light]);
  return <canvas ref={canvas} width="660" height="474" aria-label="CloudQuiz cloud mascot"/>;
}

export default function AuthLayout({children,title,subtitle,signup,verified,busy}){
  const [light,setLight]=useState(()=>localStorage.getItem("cloudQuizAuthTheme")!=="dark");
  const [paused,setPaused]=useState(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [field,setField]=useState("");
  const [cover, setCover] = useState(false);
  const revealTimer = useRef(null);

  useEffect(() => () => clearTimeout(revealTimer.current), []);

  function stopTyping() {
    clearTimeout(revealTimer.current);
    setCover(false);
  }

  function handleInput(event) {
    if (!event.target.matches("input[data-secret]")) return;
    clearTimeout(revealTimer.current);
    setCover(true);
    revealTimer.current = setTimeout(() => setCover(false), 800);
  }

  let message=signup?"Let’s get you set up!":"Ready when you are!";
  if(field==="name")message="Nice to meet you!";
  if(field==="email")message="I’m following along!";
  if(cover)message="No peeking, I promise!";
  if(busy)message="Opening your demo…";
  if(verified)message="Check your inbox!";
  function changeTheme(){
    localStorage.setItem("cloudQuizAuthTheme",light?"dark":"light");
    setLight(!light);
  }
  return <div className={light?"cq cq-light":"cq"}>
    <header>
      <Link to="/" className="cq-logo"><span><FiCloud/><FiCheck/></span>CloudQuiz</Link>
      <button type="button" aria-label={paused?"Play motion":"Pause motion"} title={paused?"Play motion":"Pause motion"} onClick={()=>setPaused(!paused)}>{paused?<FiPlay/>:<FiPause/>}</button>
      <button type="button" className="cq-toggle" onClick={changeTheme} aria-label={light?"Dark mode":"Light mode"}>{light?<FiMoon/>:<FiSun/>}<span>{light?"Dark mode":"Light mode"}</span></button>
      <Link className="cq-action" to={signup?"/":"/signup"}>{signup?"Sign in":"Create account"}<FiArrowUpRight/></Link>
    </header>
    <main>
      <section className="cq-intro">
        <div className="cq-copy">
          <small>Online exams &amp; learning</small>
          <h1>{signup?"Join CloudQuiz.":"Create quizzes."}<br/>{signup?"Learn together. ":"Take exams. "}<em>Track progress.</em></h1>
          <p>Teachers can turn a syllabus into a quiz. Students can take timed exams and review their results.</p>
        </div>
        <div className="cq-art">
          <Mascot cover={cover} joy={verified} paused={paused} light={light}/>
          <span>{message}</span>
        </div>
        <div className="cq-features"><span><FiCpu/>AI quiz generator</span><span><FiClock/>Timed exams</span><span><FiBarChart2/>Score reports</span></div>
      </section>
      <section className="cq-panel" onInput={handleInput}
        onFocus={event=>setField(event.target.dataset.secret?"secret":event.target.autocomplete)}
        onBlur={() => { stopTyping(); setField(""); }}>
        <div><h2>{title}</h2><p>{subtitle}</p></div>
        {children}
      </section>
    </main>
  </div>
}
