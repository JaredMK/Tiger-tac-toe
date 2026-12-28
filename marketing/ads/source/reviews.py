# The friends' texts ad: python3 reviews.py (after art.js and reviews_art.js). A mock-serious trailer score made here, the
# game's own effects at their real moments, then the game's music for the end card.
import json,subprocess,wave,sys,numpy as np
from PIL import Image,ImageDraw
J=json.load(open('reviews.json')); S=J['scenes']; X,Y,W,H=J['box']; FPS=30; SR=48000; SRC=''; BEAT=60/116
F=[0]
for s in S: F.append(F[-1]+round(s['d']*FPS))
T=F[-1]/FPS; L=round(T*SR); tt=np.arange(L)/SR; N=lambda t:int(round(t*SR)); rng=np.random.default_rng(int(__import__('os').environ.get('SEED',6)))
# --- sound
def rs(x,a): m=int(len(x)*SR/a); return np.interp(np.arange(m)*a/SR,np.arange(len(x)),x)
sfx=lambda n:rs(np.fromfile(f'{SRC}sfx/{n}.44100.f32','f4'),44100)
def lp(x,f):   # a soft low-pass
    X_=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X_/(1+(q/f)**4),len(x))
def boom(d=2.0,a=1.):
    t=np.arange(N(d))/SR; ph=2*np.pi*(45*t+ (130-45)*.05*(1-np.exp(-t/.05))); x=np.tanh(2.6*np.sin(ph)*np.exp(-t/.42))+.5*lp(rng.normal(size=len(t)),900)*np.exp(-t/.06)
    return a*x*np.minimum(1,t/.002)
def brass(semi,d=2.4):
    t=np.arange(N(d))/SR; x=np.zeros_like(t)
    for m,g in ((1,1),(1.5,.7),(2,.8),(3,.35)):
        for det in (-.006,0,.005):
            f=55*2**(semi/12)*m*(1+det); x+=g*(2*((f*t+rng.random())%1)-1)
    e=np.minimum(1,t/.03)*np.exp(-t/.95); return np.tanh(.35*(lp(x,420)+.35*lp(x,1600)*np.exp(-t/.25)))*e
dry=np.zeros(L+SR*4); ef=np.zeros(L+SR*4)
def add(b,x,t,g): i=N(t); b[i:i+len(x)]+=g*x
stop=next(F[i]/FPS for i,s in enumerate(S) if 'p' in s); end=F[-2]/FPS
lead=F[2]/FPS   # the fanfare's length: the title and the first text
pad=np.zeros(N(stop)); t=np.arange(len(pad))/SR
for f in (110,164.81,220,261.63,329.63):
    for det in (-.004,.004): pad+=2*((f*(1+det)*t+rng.random())%1)-1
pad=lp(pad,900)*(.75+.25*np.sin(2*np.pi*7*t))*np.interp(t,[0,lead,lead+.4,stop],[0,0,.5,1]); add(dry,pad,0,.13)
for i,s in enumerate(S):
    a=F[i]/FPS
    if 'note' in s: add(dry,boom(),a,.55); add(dry,brass(s['note']),a,.5)
    if s.get('hit'): add(dry,boom(.5),a,.28)
    if 'v' in s:   # the game's own effects, where the game played them
        sh,s0,s1=s['v'][:3]
        for e in json.load(open(f'shots/{sh}.json'))['snd']:
            if e['n'] in ('tap','turn','go','yourTurn') or not s0-40<=e['t']<s1-30: continue
            x=np.fromfile(f"sfx/{e['n']}.44100.f32",'f4'); x=rs(x,44100*e.get('r',1)); add(ef,x,a+max(0,e['t']-s0)/1000*s['d']*1000/(s1-s0),1.2*e.get('v',1)*{'snkTurn':.6}.get(e['n'],1))
# the fanfare: ta-ta-ta TAAA, then up through D and E, home on a big A major with a cymbal
def horn(midi,d,bright=2600):
    t=np.arange(N(d+.25))/SR; f=440*2**((midi-69)/12); x=np.zeros_like(t)
    for det in (-.004,.0,.005): x+=2*((f*(1+det)*t+.0025*f*np.sin(2*np.pi*5.2*t)*np.clip(t-.25,0,.2)+rng.random())%1)-1
    return (.6*lp(x,bright)+.4*lp(x,900))*np.minimum(1,t/.018)*np.where(t<d,1-.25*t/d,np.maximum(0,1-(t-d)/.25)*.75)
def chord(notes,a,d,g=.085):
    g*=.72
    for m in notes: add(dry,horn(m,d),a,g)
HIT=.5; A_=(45,57,61,64,69); G=F[1]/FPS
sw_=sum(horn(m,HIT,1800) for m in A_); sw_*=np.interp(np.arange(len(sw_))/SR,[0,HIT,HIT+.12],[.12,1,0])**1.4; add(dry,sw_,0,.085*.72*1.2)   # the opening: one smooth swell into the big chord
u_=N(HIT); add(dry,lp(rng.normal(size=u_),3000)*(np.arange(u_)/u_)**3,0,.07); add(dry,boom(.6),0,.22)
chord((33,45,57,61,64,69,73,76),HIT,G-HIT-.12,.09); add(dry,boom(),HIT,.6)
for nn,a_,d_ in (((38,50,57,62,66,74),0,.42),((40,52,59,64,68,76),.5,.42)): chord(nn,G+a_,d_); add(dry,boom(.8),G+a_,.4)
chord((33,45,57,64,69,73,76,81),G+1.0,lead-G-1.15,.085); add(dry,boom(),G+1.0,.6)
# the App Store review: strings and a drum roll swell to the fanfare on "A triumph."
R=next(F[i]/FPS for i,s in enumerate(S) if s.get('review')); TR=next(F[i]/FPS for i,s in enumerate(S) if s.get('burst'))
t=np.arange(N(TR-R))/SR; sw=np.zeros(len(t))
for f in (110,220,277.18,329.63,440,554.37):
    for det in (-.004,.004): sw+=2*((f*(1+det)*t+rng.random())%1)-1
add(dry,lp(sw,1400)*np.linspace(.25,1,len(t))**1.6*(.8+.2*np.sin(2*np.pi*7*t)),R,.085)
for k_ in range(16): add(dry,boom(.35),TR-1.6+k_*.1,.04+.010*k_)
for k_ in range(3): chord(A_,TR-.5+k_*.5/3,.1)
chord((33,45,57,61,64,69,73,76),TR,1.25,.09); add(dry,boom(),TR,.6)
q5=F[S.index(next(s for s in S if s.get('burst')))+1]/FPS
for nn,a_ in (((38,50,57,62,66,74),0),((40,52,59,64,68,76),.6)): chord(nn,q5+a_,.45); add(dry,boom(.8),q5+a_,.45)
chord((33,45,57,64,69,73,76,81),q5+1.2,.7,.085); add(dry,boom(),q5+1.2,.6)
u=N(1.9); r=np.arange(u)/u; add(dry,lp(rng.normal(size=u),3500)*r**3,stop-1.9,.10)
ir=rng.normal(size=N(1.5))*np.exp(-np.arange(N(1.5))/SR/.35); ir=lp(ir,2500); ir/=np.sqrt((ir**2).sum())
n=len(dry)+len(ir); wet=np.fft.irfft(np.fft.rfft(dry,n)*np.fft.rfft(ir,n),n)[:len(dry)]
score=.72*(dry+.35*wet); score[N(stop):N(R)]=0; score[N(end):]=0; score[N(end)-960:N(end)]*=np.linspace(1,0,960); f=N(.02); score[N(stop)-f:N(stop)]*=np.linspace(1,0,f)   # the music stops dead for the punch line
add(ef,sfx('thunk'),stop+.12,1.3); add(ef,sfx('thunk'),F[[i for i,s in enumerate(S) if 'p' in s][1]]/FPS+.1,1.3)
y=np.stack([score,score])[:,:L]+ef[:L]; m0=N(15*4*BEAT); q=N(4*BEAT)
mus=np.stack([sum(rs(np.fromfile(f'{SRC}mus_{k}{c}.f32','f4'),32000)[m0:m0+q] for k in 'kb') for c in 'LR']); gm=10**(-12.5/20)/np.sqrt((mus**2).mean()); mus*=gm; mus[:,:N(.01)]*=np.linspace(0,1,N(.01)); mus[:,-96:]*=np.linspace(1,0,96); y[:,N(end):N(end)+q]+=mus
bt=rs(np.fromfile('button.f32','f4'),32000)*.404*gm*1.15; i_=N(end)+q; bt=bt[:L-i_]; y[:,i_:i_+len(bt)]+=bt   # the loop's last bar, then one last chord
z=np.zeros(L); x=sfx('stamp')[:L-N(end)]; z[N(end):N(end)+len(x)]=x; y+=1.3*z
y*=np.interp(tt,[0,.005,T-.15,T],[0,1,1,0]); a=np.abs(y).max(0)
# a limiter that looks 5 ms ahead, so the louder mix never clips or crackles
B=240; pk=np.pad(a,(0,-L%B)).reshape(-1,B).max(1); pk=np.maximum(pk,np.maximum(np.r_[pk[1:],0],np.r_[0,pk[:-1]])); want=np.minimum(1,.82/np.maximum(pk,1e-9)); gn=want.copy()
for i_ in range(1,len(gn)): gn[i_]=min(want[i_],gn[i_-1]+(1-gn[i_-1])*.035)
for i_ in range(len(gn)-2,-1,-1): gn[i_]=min(gn[i_],gn[i_+1]+.25)
y=np.clip(y*np.interp(np.arange(L),np.arange(len(gn))*B+B/2,gn),-.86,.86); print('limiter: lowest gain dB',20*np.log10(gn.min()),'share over 3 dB',(gn<.707).mean(),'clipped',(np.abs(y)>=.86).mean())
w=wave.open('reviews.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y.T*32767).astype('<i2').tobytes()); w.close()
print('length',T,'over',(a>.6).mean().round(3),*[(i,round(float(20*np.log10(np.sqrt((y[:,N(F[i]/FPS):N(F[i+1]/FPS)]**2).mean())+1e-9)),1)) for i in range(len(S))])
if 'sound' in sys.argv: sys.exit()
# --- picture: a dark theater, a slow push in on each text
yy,xx=np.mgrid[0:192,0:108]; v=np.clip(1-np.hypot((xx-54)/75,(yy-75)/115),0,1)[...,None]
bg=Image.fromarray((np.array([13,11,12])+v*np.array([52,14,18])).astype('u1')).resize((1080,1920),Image.BICUBIC)
stage=bg.copy(); h=Image.open('rv_head.png'); stage.paste(h,(0,0),h); stage.paste((247,197,43),(X-7,Y-7,X+W+7,Y+H+7))
def lay(f): im=Image.open(f).convert('RGBA'); bb=im.getbbox(); return im.crop(bb),bb[0],bb[1]
EL=[lay(f'art/rivalry_e{i}.png') for i in (1,2,3)]; POP=[.62,1.1,1.05,.99]
def endcard(k):   # the end card: its rays turning, its three parts popping in half a beat apart
    fr=Image.open(f'art/eb_{k%90:03d}.png').convert('RGB')
    for n_,(im,x_,y_) in enumerate(EL):
        j_=k-round(n_*.5*BEAT*FPS)
        if j_<0: continue
        if j_<len(POP): w_,h_=round(im.width*POP[j_]),round(im.height*POP[j_]); fr.paste(im.resize((w_,h_),Image.BICUBIC),(x_+(im.width-w_)//2,y_+(im.height-h_)//2),im.resize((w_,h_),Image.BICUBIC))
        else: fr.paste(im,(x_,y_),im)
    return fr
def dims(shot):
    w_,h_=subprocess.run(['ffprobe','-v','error','-select_streams','v','-show_entries','stream=width,height','-of','csv=p=0',f'shots/{shot}.mp4'],capture_output=True,text=True).stdout.strip().split(','); return int(w_),int(h_)
# the opening: turning gold rays and confetti
yy,xx=np.mgrid[0:960,0:540]; ang=np.arctan2(yy-377,xx-270); far=np.clip(np.hypot(xx-270,yy-377)/620,0,1)[...,None]
RED_,GLD=np.array([176,30,34.]),np.array([247,190,43.]); base=np.asarray(bg.resize((540,960))).astype('f4')
def glow(sec,lv):   # lv: 1 full gold rays, less = dimmed into the dark theater
    w_=np.clip(np.sin(ang*14+sec*.9)*6+.5,0,1)[...,None]; x=(RED_+w_*(GLD-RED_))*(1-.35*far)
    return Image.fromarray((base*(1-lv)+x*lv).clip(0,255).astype('u1')).resize((1080,1920),Image.BILINEAR)
cf=[(rng.choice([-1,1]),rng.uniform(250,1500),rng.uniform(900,2300),rng.uniform(10,22),rng.uniform(0,6),rng.uniform(4,13),((247,197,43),(224,49,46),(255,248,232),(88,168,207))[rng.integers(4)]) for _ in range(150)]
def confetti(im,s):
    if s<0: return
    dr=ImageDraw.Draw(im)
    for sd,vx,vy,z_,p0,sp,co in cf:
        dx=vx*(1-np.exp(-1.3*s))/1.3; y_=1500-vy*(1-np.exp(-1.3*s))/1.3*1.15+230*s*s; x_=(-20+dx) if sd<0 else (1100-dx)
        a_=p0+sp*s; c_,s_=np.cos(a_),np.sin(a_); w2,h2=z_,z_*.6*abs(np.cos(a_*1.7))+2
        dr.polygon([(x_+i_*w2*c_-j_*h2*s_,y_+i_*w2*s_+j_*h2*c_) for i_,j_ in ((-1,-1),(1,-1),(1,1),(-1,1))],fill=co,outline=(23,19,15))
out=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','1080x1920','-r','30','-i','-','-i','reviews.wav','-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-profile:v','high','-preset','fast','-crf','17','-maxrate','14M','-bufsize','20M','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-c:a','aac','-b:a','256k','-movflags','+faststart','tic-tac-chaos-ad-reviews-v7.mp4'],stdin=subprocess.PIPE)
for i,s in enumerate(S):
    k=F[i+1]-F[i]
    if 'v' in s:
        sh,s0,s1=s['v'][:3]; fw,fh=dims(sh); kk=fw/384; ox,oy=(round(s['v'][3][0]*kk),round(s['v'][3][1]*kk)) if len(s['v'])>3 else (0,round(156*kk)); d=(s1-s0)/1000; yx=str(oy)
        if s.get('pan'): t0_=(json.load(open(f'shots/{sh}.json'))['marks']['tap']-s0)/1000; a_,b_=round(98*kk),round(156*kk); yx=f"'{a_}+{b_-a_}*pow(clip((t-{t0_:.3f})/0.24,0,1),2)*(3-2*clip((t-{t0_:.3f})/0.24,0,1))'"
        raw=subprocess.run(['ffmpeg','-v','error','-ss',f'{s0/1000:.3f}','-t',str(d+.2),'-i',f'shots/{sh}.mp4','-vf',f"crop={W}:{H}:{ox}:{yx},setpts=(PTS-STARTPTS)*{s['d']/d},fps=30,format=rgb24,tpad=stop_mode=clone:stop_duration=1",'-frames:v',str(k),'-f','rawvideo','-'],capture_output=True,check=True).stdout
        z=W*H*3; assert len(raw)==z*k
        for j in range(k): fr=stage.copy(); fr.paste(Image.frombuffer('RGB',(W,H),raw[j*z:j*z+z],'raw','RGB',0,1),(X,Y)); out.stdin.write(fr.tobytes())
    elif 'end' in s:
        for j in range(k): out.stdin.write(endcard(j).tobytes())
    else:
        im=Image.open(f'rv_{i}.png').convert('RGBa'); bx=im.getbbox(); bx=(max(0,bx[0]-30),bx[1]-30,min(1080,bx[2]+30),bx[3]+30); c=im.crop(bx); cx,cy=540-bx[0],755-bx[1]; pl=bg.crop(bx)
        for j in range(k):
            g=1 if 'p' in s else .96+.045*j/k
            if 'o' in s: q_=j/FPS; h_=0 if s.get('burst') else HIT; e_=min(1,q_/h_) if h_ else 1; g=.86+.11*e_*e_*(3-2*e_) if q_<h_ else .97+(.09 if s.get('burst') else .04)*np.exp(-(q_-h_)/.08)+.012*(q_-h_)
            sec=(F[i]+j)/FPS; back=bg
            if 'o' in s: e_=min(1,sec/HIT); back=glow(sec,.3+.7*e_*e_*(3-2*e_) if i==0 else 1)
            if 'glow' in s: back=glow(sec,.30+.7*np.exp(-(j+(99 if 'p' in s and i and 'p' in S[i-1] else 0))/5)); 
            if 'o' in s or 'glow' in s: confetti(back,sec-(HIT if sec<TR else TR)); pl=back.crop(bx)
            q=c.transform(c.size,Image.AFFINE,(1/g,0,cx-cx/g,0,1/g,cy-cy/g),Image.BICUBIC) if g!=1 else c
            al=min(1,(j+1)/6) if i==0 else 1 if 'o' in s or ('p' in s and 'glow' in s) else min(1,(j+1)/4)
            if al<1: q=q.point(lambda p:p*al)
            f_=pl.copy(); q=q.convert('RGBA'); f_.paste(q,(0,0),q); fr=back.copy(); fr.paste(f_,bx[:2]); out.stdin.write(fr.tobytes())
out.stdin.close(); assert out.wait()==0
