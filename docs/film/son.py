# Musique originale, calculee ici (aucun echantillon) + voix, calees sur les plans.
import numpy as np, soundfile as sf
from numpy.fft import rfft,irfft
SR=48000; D={'a':8.2,'b':4.6,'c':3.6,'d':3.4,'e':4.6,'f':5,'g':4.6,'h':5.6,'i':2.5,'j':2.5,'k':2.8,'l':2.7,'m':6.6}
st={};t=0
for k,v in D.items(): st[k]=t; t+=round(v*30)/30
T=t; N=int(T*SR)+SR//10; L=np.zeros(N);R=np.zeros(N); rng=np.random.default_rng(4)
def add(x,at,g=1,pan=0):
    i=int(at*SR); 
    if i>=N: return
    x=x[:N-i]; L[i:i+len(x)]+=x*g*np.cos((pan+1)*np.pi/4)*1.2; R[i:i+len(x)]+=x*g*np.sin((pan+1)*np.pi/4)*1.2
f=lambda m:440*2**((m-69)/12)
def lp(x,c):
    X=rfft(x);w=np.fft.rfftfreq(len(x),1/SR);return irfft(X/(1+(w/c)**4)**.5,len(x))
def pad(m,d,g=.05):
    n=int(d*SR);tt=np.arange(n)/SR;x=sum(np.sin(2*np.pi*f(m)*h*(1+dt)*tt+p)/h**1.5 for h in (1,2,3,4) for dt,p in ((-.0022,0),(.0019,1.3),(0,2.1)))
    e=np.minimum(1,tt/1.1)*np.minimum(1,(d-tt)/1.4);return lp(x*e*g,1500)
def pluck(m,d=1.1,g=.1):
    n=int(d*SR);tt=np.arange(n)/SR;return g*np.exp(-tt*5)*(np.sin(2*np.pi*f(m)*tt)+.4*np.sin(4*np.pi*f(m)*tt)*np.exp(-tt*6)+.18*np.sin(6*np.pi*f(m)*tt)*np.exp(-tt*9))*np.minimum(1,tt/.004)
def heart(g=.8):
    tt=np.arange(int(.35*SR))/SR;return g*np.sin(2*np.pi*(42*tt+18*(1-np.exp(-tt*22))/22*1.6))*np.exp(-tt*13)*np.minimum(1,tt/.004)
def hat(g=.03):
    tt=np.arange(int(.09*SR))/SR;x=rng.standard_normal(len(tt));return g*(x-lp(x,6500))*np.exp(-tt*55)
def rise(d,g=.09):
    n=int(d*SR);u=np.arange(n)/n;x=rng.standard_normal(n);return g*(lp(x,900)*(1-u)+lp(x,3800)*u)*u**2.4*np.minimum(1,(1-u)*40)
def boom(g=.75):
    tt=np.arange(int(2.6*SR))/SR;return g*np.sin(2*np.pi*(34*tt+30*(1-np.exp(-tt*9))/9))*np.exp(-tt*2.1)*np.minimum(1,tt/.003)
# Ouverture : le battement du coeur a l'image (1,15 cycle par seconde).
n=0
while True:
    a=(n+.12)/1.15;b=(n+.36)/1.15
    if a>7.6: break
    add(heart(.75),a);add(heart(.42),b);n+=1
for m in (45,52,57): add(pad(m,8.8,.045),0,1,(m-52)/12)
add(pad(64,5,.035),3.4,1,.4);add(pad(69,3.6,.03),5,1,-.4);add(rise(2.6),5.6);add(boom(),st['b'])
# Corps du film : 100 a la minute, quatre accords.
B=.6;ch=[(45,(57,60,64,69)),(41,(57,60,65,69)),(48,(55,60,64,67)),(43,(55,59,62,67))];x=st['b'];i=0;end=st['m']
while x<end-.05:
    bass,c=ch[(i//4)%4]
    if i%4==0:
        d=min(4*B+1.2,T-x)
        for q,m in enumerate(c): add(pad(m,d,.034),x,1,(q-1.5)/2.2)
        add(pad(bass-12+12,d,.06),x)
    if x>st['b']+.1 or 1:
        add(heart(.5),x)
        for s in (0,1):
            note=c[(i*2+s*3)%4]+(12 if (i+s)%3 else 24);add(pluck(note,1.1,.075),x+s*B/2,1,.55*(-1)**(i+s))
        if x>st['e']: add(hat(),x+B/2,1,.2)
        if x>st['g']: add(hat(.02),x+B/4,1,-.3);add(hat(.02),x+3*B/4,1,.3)
    x+=B;i+=1
for k in 'ei': add(boom(.4),st[k])
add(rise(1.8,.08),st['m']-1.8);add(boom(.8),st['m'])
for q,m in enumerate((45,57,64,69,72,76)): add(pad(m,6.4,.036),st['m'],1,(q-2.5)/3)
for q,m in enumerate((69,72,76,81,84)): add(pluck(m,2.2,.07),st['m']+.5+q*.3,1,(-1)**q*.5)
# Reverberation simple : bruit decroissant convolue.
def rev(x):
    n=int(2.2*SR);h=lp(rng.standard_normal(n),4200)*np.exp(-np.arange(n)/SR*2.6);h/=np.sqrt((h**2).sum());M=len(x)+n;return irfft(rfft(x,M)*rfft(h,M),M)[:len(x)]
L+=.22*rev(L);R+=.22*rev(R)
say=[('b',.35,0),('c',.45,1),('d',.4,2),('e',.5,3),('f',.5,4),('g',.6,5),('h',.6,6),('i',.45,7),('j',.4,8),('k',.4,9),('l',.3,10),('m',1.2,11)]
V=np.zeros(N)
for k,o,n in say:
    a,sr=sf.read(f'v{n:02}.wav');a=np.interp(np.arange(0,len(a),sr/SR),np.arange(len(a)),a);i=int((st[k]+o)*SR);V[i:i+len(a)]+=a[:N-i]
env=lp(np.abs(V),4);duck=1-.5*np.clip(env/ (env.max()*.35),0,1)
g=np.ones(N);z=int(.9*SR);g[-z:]=np.linspace(1,0,z)
o=np.stack([L*duck*g*.62+V*.95,R*duck*g*.62+V*.95],1);o=np.tanh(o*1.05);o*=.89/np.abs(o).max();sf.write('son.wav',o,SR);print(T,{k:round(v,2) for k,v in st.items()},'rms',np.sqrt((o**2).mean()))
