(() => {
'use strict'
const $=id=>document.getElementById(id)
const view=$('view'),tour=$('tour'),root=document.documentElement
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>(x=clamp(x),x*x*(3-2*x))
let renderer,scene,camera,model,assemble,flow,labelPoint
function build(T) {
  const V=(...v)=>new T.Vector3(...v), PI=Math.PI, H=3.55
  const lightMode=matchMedia('(max-width:780px)').matches || (navigator.hardwareConcurrency || 8) <= 4
  renderer=new T.WebGLRenderer({canvas:$('model'),alpha:true,antialias:true,powerPreference:'default'})
  renderer.setClearColor(0,0)
  renderer.shadowMap.enabled=!lightMode
  renderer.shadowMap.type=T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.outputColorSpace=T.SRGBColorSpace
  scene=new T.Scene()
  camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
  const group=(parent,x=0,y=0,z=0)=>{
    const g=new T.Group(); g.position.set(x,y,z);parent.add(g);return g
  }
  model=group(scene)
  // Softbox reflections on galvanized metal.
  function texture(w,h,paint) {
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
    paint(canvas.getContext('2d'),w,h)
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace
    return tex
  }
  const studio=texture(1024,512,(c,w,h)=>{
    const gradient=c.createLinearGradient(0,0,0,h)
    ;['#ffffff','#dde8f0','#f6f7fa','#3f4852','#707b85','#dce1e4','#fafafa'].forEach((v,i)=>gradient.addColorStop([0,.27,.39,.455,.54,.66,1][i],v))
    c.fillStyle=gradient;c.fillRect(0,0,w,h)
    for(const [x,y,a,b,color] of [[35,80,150,225,'white'],[224,25,54,300,'#343c48'],[283,80,145,194,'white'],[540,80,64,200,'#1b2430'],[632,60,103,300,'white'],[785,110,48,204,'#313b47'],[858,129,130,165,'white']]){
      c.fillStyle=color;c.fillRect(x,y,a,b)
    }
  })
  studio.mapping=T.EquirectangularReflectionMapping
  const gen=new T.PMREMGenerator(renderer)
  scene.environment=gen.fromEquirectangular(studio).texture
  gen.dispose();studio.dispose()
  scene.add(new T.HemisphereLight(0xfffcf8,0xa9bbc8,.64))
  const sun=new T.DirectionalLight(0xfffbf4,1.32);sun.position.set(-4,12,4);scene.add(sun)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:28})
  sun.shadow.normalBias=.024
  sun.shadow.radius=3
  sun.shadow.intensity=.60
  sun.shadow.bias=-.0003
  const rim=new T.DirectionalLight(0xdce9ff,1.25);rim.position.set(3,5,-4);scene.add(rim)
  let seed=2982717
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  const grain=texture(512,512,c=>{
    c.fillStyle='#dedede';c.fillRect(0,0,512,512)
    for(let i=0;i<32000;i++){
      const n=180+random()*74;c.fillStyle='rgba('+n+','+n+','+n+',.65)'
      c.fillRect(random()*512,random()*512,1+random()*7,random()*3)
    }
  })
  grain.wrapS=grain.wrapT=T.RepeatWrapping
  const woodMap=texture(512,256,c=>{
    c.fillStyle='#c69466';c.fillRect(0,0,512,256)
    for(let i=0;i<3100;i++){
      c.fillStyle=random()>.5?'#7b472221':'#ffe6c92c'
      c.fillRect(random()*512,random()*256,random()*170,random()*1.7)
    }
  })
  const mat=(color,metalness=0,roughness=.7,extra={})=>new T.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:metalness>.45?.84:.43,...extra})
  const plain=color=>new T.MeshBasicMaterial({color})
  const steel=mat(0xd4dce4,.86,.37,{map:grain,bumpMap:grain,bumpScale:.0026}),
    edge=mat(0xbec9d3,.9,.26), face=mat(0xe3e9ef,.86,.34,{map:grain}),
    dark=mat(0x263039,.52,.45), black=mat(0x11161a), white=mat(0xe3e2de),
    red=mat(0xb5231d,.16,.35), blue=mat(0x136791,.25,.35),
    wood=mat(0xffffff,0,.62,{map:woodMap})
  const cube=new T.BoxGeometry(), cyl=new T.CylinderGeometry(1,1,1,lightMode?32:56)
  function mesh(g,geo,m,x=0,y=0,z=0) {
    const o=new T.Mesh(geo,m);o.position.set(x,y,z)
    if(m.isMeshStandardMaterial){o.castShadow=true;o.receiveShadow=true}
    g.add(o);return o
  }
  function box(g,m,x,y,z,w,h,d){
    const o=mesh(g,cube,m,x,y,z);o.scale.set(w,h,d);return o
  }
  function round(g,m,x,y,z,w,h,d,r) {
    const shape=new T.Shape()
    const a=w/2,b=h/2
    shape.moveTo(-a+r,-b);shape.lineTo(a-r,-b);shape.quadraticCurveTo(a,-b,a,-b+r)
    shape.lineTo(a,b-r);shape.quadraticCurveTo(a,b,a-r,b)
    shape.lineTo(-a+r,b);shape.quadraticCurveTo(-a,b,-a,b-r)
    shape.lineTo(-a,-b+r);shape.quadraticCurveTo(-a,-b,-a+r,-b)
    const geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:true,bevelSize:r*.16,bevelThickness:r*.16,bevelSegments:2,curveSegments:5})
    geo.translate(0,0,-d/2);return mesh(g,geo,m,x,y,z)
  }
  function rod(g,m,a,b,r) {
    const delta=b.clone().sub(a),center=a.clone().lerp(b,.5)
    const o=mesh(g,cyl,m,...center.toArray())
    o.scale.set(r,delta.length(),r)
    o.quaternion.setFromUnitVectors(V(0,1,0),delta.normalize())
    return o
  }
  const pole=(g,m,x,y,z,r,h)=>rod(g,m,V(x,y-h/2,z),V(x,y+h/2,z),r)
  const ring=(g,m,pt,axis,r,thick=.018)=>{
    const o=mesh(g,new T.TorusGeometry(r,thick,6,lightMode?32:56),m,...pt.toArray())
    o.quaternion.setFromUnitVectors(V(0,0,1),axis.clone().normalize());return o
  }
  const shade=texture(128,128,c=>{
    const radial=c.createRadialGradient(64,64,0,64,64,64)
    radial.addColorStop(0,'rgba(24,30,36,.55)');radial.addColorStop(.55,'rgba(39,44,55,.23)');radial.addColorStop(1,'rgba(32,38,44,0)')
    c.fillStyle=radial;c.fillRect(0,0,128,128)
  })
  function shadow(g,x,y,z,w,d,opacity=.55) {
    const o=mesh(g,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shade,transparent:true,opacity,depthWrite:false}),x,y,z)
    o.rotation.x=-PI/2;return o
  }
  const builds=[]
  function part(start,end,position,offset=[0,.65,0],parent=model) {
    const o=group(parent,...position)
    builds.push({o,start,end,pos:o.position.clone(),offset:V(...offset)})
    return o
  }
  // The grille faces the street along the negative X axis.
  function grille(parent,accent) {
    const g=group(parent);g.rotation.y=-PI/2
    round(g,face,0,0,0,1.66,1.66,.102,.069)
    round(g,dark,0,0,.055,1.38,1.38,.05,.032)
    box(g,black,0,0,.09,1.33,1.33,.012)
    for(let j=0;j<9;j++){
      const y=.581-j*.146
      const blade=box(g,face,0,y,.147,1.318,.025,.113)
      blade.rotation.x=.5
      box(g,edge,0,y-.023,.191,1.319,.014,.013)
    }
    for(const x of [-.744,.744])for(const y of [-.744,.744]){
      rod(g,edge,V(x,y,.052),V(x,y,.079),.039)
      box(g,dark,x,y,.08,.049,.008,.002).rotation.z=.34
      box(g,dark,x,y,.08,.008,.049,.002).rotation.z=.34
    }
    box(g,accent,0,-.753,.059,.22,.036,.009)
    for(const side of [-1,1]){
      box(g,edge,.668*side,0,.112,.017,1.32,.035)
      box(g,edge,0,.67*side,.112,1.34,.016,.035)
    }
    round(g,dark,0,0,-.09,1.48,1.48,.06,.035)
    round(g,steel,0,0,-.21,1.45,1.45,.19,.04)
    const hood=mesh(g,new T.CylinderGeometry(.325,.94,.46,4),steel,0,0,-.54)
    hood.rotation.order='XYZ';hood.rotation.x=-PI/2;hood.rotation.y=PI/4
    rod(g,steel,V(0,0,-.75),V(0,0,-1),.247)
    for(const z of [-.78,-.946,-.99])ring(g,edge,V(0,0,z),V(0,0,1),.25)
    rod(g,black,V(0,0,-1),V(0,0,-1.005),.217)
  }
  const inlet=group(model,-5,H,-2.5)
  grille(inlet,red)
  const ground=shadow(model,-4.75,H-.95,-2.5,2.4,2.65,.61)
  function pipe(start,end,a,b,r=.218) {
    const dir=b.clone().sub(a),len=dir.length()
    dir.normalize()
    const g=group(model,...a.toArray())
    g.quaternion.setFromUnitVectors(V(0,1,0),dir)
    const run=group(g)
    rod(run,steel,V(),V(0,len,0),r)
    const n=Math.max(1,Math.round(len/.62))
    for(let k=0;k<=n;k++){
      const y=.014+(len-.028)*k/n
      ring(run,edge,V(0,y,0),V(0,1,0),r,.013)
      if(!k||k===n)ring(run,dark,V(0,y+.016,0),V(0,1,0),r,.006)
    }
    builds.push({o:run,start,end,axis:'y'})
    return run
  }
  function elbow(start,end,center,from,to,r=.218){
    const u=from.clone().sub(center),v=to.clone().sub(center)
    const pts=Array.from({length:13},(_,i)=>center.clone().addScaledVector(u,Math.cos(i*PI/24)).addScaledVector(v,Math.sin(i*PI/24)))
    const curve=new T.CatmullRomCurve3(pts),g=group(model)
    const geo=new T.TubeGeometry(curve,24,r,32,false)
    mesh(g,geo,steel)
    builds.push({o:g,start,end,geo})
    for(let j=0;j<=4;j++){
      const o=ring(model,edge,curve.getPointAt(j/4),curve.getTangentAt(j/4),r,.016)
      builds.push({o,start:start+(end-start)*j/4,end:start+(end-start)*j/4+.035,gate:true})
    }
  }
  const A=(x,z,y=H)=>V(x,y,z)
  pipe(.04,.44,A(-4,-2.5),A(-3.64,-2.5),.244)
  const valve=part(.29,.64,[-3.72,H,-2.5],[0,.58,0])
  box(valve,dark,0,.258,0,.19,.105,.23)
  box(valve,red,0,.357,0,.15,.123,.193)
  pole(valve,black,0,.427,0,.04,.019)
  const filter=part(.46,.93,[-3.31,H,-2.5],[0,.05,.87])
  box(filter,steel,0,0,0,.59,.78,.79)
  for(const x of [-.29,.29])box(filter,edge,x,0,0,.036,.83,.83)
  box(filter,dark,0,0,.406,.405,.57,.036)
  for(let i=0;i<9;i++)box(filter,white,0,i*.056-.225,.431,.355,.029,.017)
  pipe(.9,1.17,A(-3.02,-2.5),A(-2.78,-2.5))
  const unit=part(1.36,1.97,[-1.88,H,-1.85],[0,1.08,-.14])
  box(unit,dark,0,0,0,1.8,1.16,2.16)
  for(const x of [-.45,.45]){
    box(unit,face,x,0,0,.874,1.17,2.10)
    box(unit,white,x,0,1.071,.85,1.065,.044)
    for(const y of [-.42,.42])box(unit,dark,x-.315,y,1.112,.055,.107,.038)
  }
  for(const y of [-.562,.562])box(unit,edge,0,y,1.08,1.81,.056,.059)
  box(unit,dark,-.38,.155,1.119,.447,.253,.055)
  box(unit,blue,-.4,.155,1.15,.297,.132,.012)
  box(unit,red,.41,.359,1.102,.334,.062,.015)
  for(const z of [-.65,.65])for(const x of [-1,1]){
    rod(unit,steel,V(x*.88,0,z),V(x*1.03,0,z),.232)
    ring(unit,z<0?blue:red,V(x*1.02,0,z),V(1,0,0),.234,.026)
  }
  // Two supply branches, followed by the independent return circuit.
  pipe(1.84,2.34,A(-.85,-2.5),A(.86,-2.5))
  pipe(2.32,2.73,A(.86,-2.5),A(3.02,-2.5))
  elbow(2.72,3,A(3.02,-2.02),A(3.02,-2.5),A(3.5,-2.02))
  pipe(2.53,3.24,A(.86,-2.5),A(.86,-.52),.18)
  pipe(3,3.5,A(3.5,-2.02),A(3.5,1.92))
  function diffuser(x,z,r,start,m) {
    const y=H-.37
    elbow(start,start+.18,A(x,z-.37,y),A(x,z-.37),A(x,z,y),r)
    pipe(start+.16,start+.28,A(x,z,y),A(x,z,2.99),r)
    const g=part(start+.22,start+.51,[x,2.91,z],[0,-.71,0])
    pole(g,white,0,.045,0,.362,.12)
    pole(g,m,0,-.02,0,.37,.036)
    pole(g,dark,0,-.051,0,.303,.039)
    pole(g,white,0,-.077,0,.253,.057)
    ring(g,edge,V(0,.098,0),V(0,1,0),.287,.014)
  }
  diffuser(.86,-.15,.18,3.27,blue)
  diffuser(3.5,2.29,.218,3.5,blue)
  pipe(4,4.24,A(-.85,-1.2),A(-.45,-1.2),.198)
  elbow(4.21,4.43,A(-.45,-.78),A(-.45,-1.2),A(-.03,-.78),.198)
  pipe(4.4,4.54,A(-.03,-.78),A(-.03,.51),.198)
  elbow(4.5,4.6,A(-.44,.51),A(-.03,.51),A(-.44,.92),.198)
  pipe(4.57,4.69,A(-.44,.92),A(-1.26,.92),.198)
  elbow(4.65,4.76,A(-1.26,1.34),A(-1.26,.92),A(-1.68,1.34),.198)
  pipe(4.74,4.82,A(-1.68,1.34),A(-1.68,1.68),.198)
  diffuser(-1.68,2.05,.198,4.78,red)
  pipe(4.12,4.34,A(-2.91,-1.2),A(-3.23,-1.2))
  elbow(4.28,4.48,A(-3.23,-.81),A(-3.23,-1.2),A(-3.62,-.81))
  pipe(4.45,4.74,A(-3.62,-.81),A(-3.62,1.22))
  elbow(4.71,4.92,A(-4,1.22),A(-3.62,1.22),A(-4,1.6))
  const exhaust=part(4.75,5.05,[-5,H,1.6],[-.7,.3,0])
  grille(exhaust,red)
  // Suspended clamps around the duct, with an anchor plate above.
  function hanger(x,z,across,at,r=.218) {
    const g=part(at,at+.2,[x,H,z],[0,.24,0])
    if(across)g.rotation.y=Math.PI/2
    for(const t of [-.03,.03])ring(g,edge,V(0,0,t),V(0,0,1),r+.012,.018)
    rod(g,dark,V(0,0,-.03),V(0,0,.03),r+.016)
    for(const side of [-1,1]){
      box(g,edge,(r+.036)*side,0,0,.087,.033,.095)
      pole(g,dark,(r+.043)*side,.02,0,.017,.083)
    }
    pole(g,edge,0,.457,0,.018,.49)
    pole(g,dark,0,r+.056,0,.048,.075)
    box(g,edge,0,.703,0,.24,.036,.14)
  }
  hanger(.13,-2.5,true,2.45)
  hanger(2.42,-2.5,true,2.71)
  hanger(3.5,-1.37,false,3.21)
  hanger(3.5,1.37,false,3.52)
  hanger(.86,-.99,false,3.29,.18)
  hanger(-3.62,.24,false,4.74)
  hanger(-.03,-.06,false,4.58,.198)
  for(const x of [-.76,.76])for(const z of [-.92,.92]){
    pole(unit,edge,x,.64,z,.022,.159)
    box(unit,dark,x,.723,z,.13,.025,.09)
  }
  // A cutaway with an exposed service zone above the living space.
  const floor=part(5,5.6,[0,0,0],[0,-2.5,0])
  box(floor,white,0,-.17,0,10.08,.32,8.1)
  box(floor,dark,0,-.34,0,9.96,.07,7.99)
  const oak=mat(0xe2dfd8,0,.72,{map:woodMap})
  for(let i=0;i<24;i++)box(floor,oak,0,0,-3.83+i/3,10,.041,.33)
  shadow(floor,0,-.39,0,14.4,11.4,.54)
  const wall=part(5.15,5.8,[0,0,0],[0,-1.7,0])
  box(wall,white,0,1.36,-3.94,10,2.7,.15)
  box(wall,white,-4.93,.185,0,.14,.35,8)
  const cutGlass=mat(0xc3d3d9,0,.5,{transparent:true,opacity:.115,depthWrite:false})
  const cut=box(wall,cutGlass,-4.93,1.52,0,.14,2.32,8)
  cut.castShadow=false
  for(const z of [-3.88,3.94])box(wall,white,-4.93,1.38,z,.14,2.74,.12)
  box(wall,white,-4.93,2.71,0,.14,.08,8)
  for(const z of [-2.5,1.6])box(wall,white,-4.913,3.54,z,.167,1.78,1.79)
  box(wall,white,4.92,1.38,0,.16,2.76,8)
  box(wall,dark,4.826,1.48,.24,.055,2.31,6.52)
  const glass=mat(0xbcd9e5,.24,.25)
  for(let i=0;i<5;i++){
    box(wall,glass,4.78,1.48,-2.34+i*1.29,.047,2.18,1.231)
    box(wall,white,4.74,1.49,-2.974+i*1.29,.119,2.33,.052)
  }
  box(wall,white,4.72,.35,.24,.29,.098,6.59)
  for(let i=0;i<21;i++)box(wall,wood,1.22+i*.147,1.35,-3.83,.105,2.65,.074)
  box(wall,black,2.65,1.35,-3.762,1.8,1.01,.08)
  box(wall,wood,2.65,.26,-3.48,2.87,.44,.55)
  const kitchen=part(5.35,5.94,[0,0,0],[0,-1.1,0])
  const sage=mat(0x69746c),cream=mat(0xded6c8),linen=mat(0xc2b7a4)
  for(let i=0;i<6;i++) {
    const x=-4.41+i*.755
    box(kitchen,sage,x,.5,-3.33,.742,.91,.94)
    box(kitchen,dark,x,.832,-2.85,.32,.022,.021)
    box(kitchen,wood,x,2.23,-3.565,.742,.81,.54)
  }
  box(kitchen,white,-2.52,1,-3.33,4.63,.085,1.02)
  box(kitchen,dark,-2.72,1.05,-3.34,.83,.03,.54)
  box(kitchen,sage,-1.66,.47,1.3,1.07,.91,2.93)
  box(kitchen,white,-1.66,.965,1.3,1.29,.1,3.15)
  box(kitchen,black,-1.7,1.025,2.06,.77,.024,.91)
  for(const x of [-1.89,-1.51])for(const z of [1.86,2.26])ring(kitchen,edge,V(x,1.04,z),V(0,1,0),.141,.008)
  for(let i=0;i<3;i++){
    const z=.31+i*.987
    pole(kitchen,wood,-2.74,.65,z,.292,.097)
    for(const s of [-1,1])for(const t of [-1,1])rod(kitchen,dark,V(-2.74+.195*s,.03,z+.195*t),V(-2.74+.13*s,.61,z+.13*t),.023)
    shadow(kitchen,-2.74,.029,z,1.1,1.1)
  }
  const living=part(5.42,6,[0,0,0],[0,-1.25,0])
  box(living,cream,2.41,.039,.41,4.07,.036,4.21)
  const sofa=group(living,2.37,0,1.85)
  shadow(sofa,0,.067,0,5.45,2.6,.81)
  function cushion(m,x,y,z,w,h,d){
    const c=round(sofa,m,x,y,z,w,d,h,.103);c.rotation.x=-PI/2;return c
  }
  cushion(linen,0,.29,0,3.31,.34,1.13)
  cushion(linen,0,.68,.452,3.31,.66,.28)
  for(const x of [-1.52,1.52])cushion(linen,x,.52,0,.285,.621,1.13)
  for(let i=-1;i<=1;i++) {
    cushion(cream,i*.903,.496,-.097,.888,.201,.82)
    cushion(cream,i*.904,.82,.22,.889,.565,.235).rotation.x+=.12
  }
  cushion(sage,-1.08,.834,-.036,.442,.405,.216).rotation.z=.22
  shadow(living,2.28,.071,-.305,2.55,2.28)
  pole(living,wood,2.28,.245,-.31,.43,.365)
  pole(living,wood,2.28,.46,-.31,.807,.082)
  box(living,white,2.04,.536,-.36,.397,.073,.267)
  pole(living,red,2.57,.607,-.275,.104,.21)
  const leafGeo=new T.SphereGeometry(1,10,7),green=mat(0x46603f)
  function plant(x,z,size) {
    const g=group(living,x,.03,z)
    pole(g,white,0,.31,0,.31,.613)
    pole(g,black,0,.62,0,.288,.02)
    for(let i=0;i<16;i++){
      const a=i*2.4,r=.24+random()*.29,y=.82+random()*.93
      const end=V(r*Math.sin(a),y,r*Math.cos(a))
      rod(g,green,V(0,.61,0),end,.013)
      const l=mesh(g,leafGeo,i%3?green:sage,...end.toArray())
      l.scale.set(.117,.286,.048);l.rotation.set(.83,a,.25)
    }
    g.scale.setScalar(size)
  }
  plant(4.12,-2.93,1);plant(-4.18,3,.78)
  // Fixtures and fine contact shading on the cutaway.
  shadow(kitchen,-1.63,.023,1.31,2.95,5.1,.78)
  shadow(kitchen,-2.65,.025,-3.04,7.6,2.75,.71)
  shadow(living,4.2,.027,-2.86,1.66,1.74,.94)
  shadow(living,2.62,.028,-3.27,5,1.69,.75)
  const brass=mat(0xc39664,.74,.36)
  const lit=plain(0xffe6b6)
  box(kitchen,lit,-2.49,1.816,-3.31,4.44,.026,.046)
  for(const z of [-.49,.25]){
    pole(kitchen,dark,-2.32,2.35,z,.012,1.32)
    pole(kitchen,brass,-2.32,1.77,z,.08,.2)
    pole(kitchen,lit,-2.32,1.655,z,.079,.036)
  }
  pole(kitchen,edge,-2.68,1.24,-3.68,.029,.42)
  rod(kitchen,edge,V(-2.68,1.437,-3.68),V(-2.68,1.437,-3.36),.029)
  pole(kitchen,edge,-2.68,1.391,-3.36,.031,.13)
  for(let i=0;i<4;i++)pole(kitchen,i%2?white:brass,-4+i*.16,1.18,-3.64,.073,.279)
  for(let i=0;i<6;i++)box(wall,i%2?sage:white,3.27+i*.107,.6,-3.41,.09,.3+i*.016,.26)
  for(let z of [-2.7,3.19])for(let i=0;i<6;i++)
    pole(wall,linen,4.51-.047*(i%2),1.425,z+.082*i,.063,2.63)
  box(living,wood,1.75,.592,-.35,.27,.038,.238)
  for(const z of [-1.4,-1.32,2,2.08])box(living,linen,2.41,.07,z,3.98,.008,.029)
  // Batch identical, rigid pieces within each independently moving module.
  const movable=new Set(builds.map(step=>step.o))
  model.traverse(g=>{
    if(!g.isGroup)return
    const batches=new Map()
    for(const obj of g.children){
      if(!obj.isMesh||movable.has(obj)||obj.material.transparent||obj.geometry.drawRange.count!==Infinity)continue
      const key=obj.geometry.id+':'+obj.material.id
      if(!batches.has(key))batches.set(key,[])
      batches.get(key).push(obj)
    }
    for(const objects of batches.values()){
      if(objects.length<3)continue
      const source=objects[0]
      const batch=new T.InstancedMesh(source.geometry,source.material,objects.length)
      batch.castShadow=source.castShadow;batch.receiveShadow=source.receiveShadow
      objects.forEach((obj,i)=>{obj.updateMatrix();batch.setMatrixAt(i,obj.matrix);g.remove(obj)})
      g.add(batch)
    }
  })
  // Visible paths on the ducts and animated traces in the room.
  const routes=[]
  const tracer=new T.SphereGeometry(1,8,5)
  const cyan=plain(0x067fba), warm=plain(0xdf5538)
  const lines=[cyan,warm].map(m=>{const line=m.clone();line.transparent=true;line.opacity=.68;line.depthWrite=false;return line})
  function route(start,points,m,count=12,r=.027) {
    const pts=points.map(a=>V(...a))
    const path=new T.CatmullRomCurve3(pts,false,'centripetal')
    const g=group(model)
    mesh(g,new T.TubeGeometry(path,65,r*.95,6,false),lines[m===cyan?0:1])
    const beads=new T.InstancedMesh(tracer,m,count)
    beads.frustumCulled=false
    beads.instanceMatrix.setUsage(T.DynamicDrawUsage)
    g.add(beads)
    const length=path.getLength()
    routes.push({path,beads,g,length,r,start})
  }
  const y=H+.225
  for(let i=-1;i<=1;i++)route(0,[[-6.30,H+.29*i,-2.5],[-5.7,H+.18*i,-2.5],[-5.23,H+.17*i,-2.5]],cyan,4,.013)
  route(1.97,[[-4.8,y,-2.5],[-4.1,y,-2.5],[-3.67,H+.42,-2.5],[-3.08,H+.46,-2.5],[-2.63,H+.597,-2.5],[-1.3,H+.597,-2.5],[-.81,y,-2.5]],cyan)
  route(3.91,[[-.82,y,-2.5],[.86,y,-2.5],[2.99,y,-2.5],[3.4,y,-2.39],[3.5,y,-2],[3.5,y,1.9],[3.42,3.54,2.39],[3.35,3,2.47]],cyan,17)
  route(3.78,[[.86,y,-2.5],[.86,y,-1.92],[.86,y,-.55],[.76,3.52,-.03],[.72,3,.01]],cyan,6)
  for(const [x,z] of [[.86,-.15],[3.5,2.29]])for(const t of [-1,0,1]){
    route(4,[[x+.12*t,2.82,z],[x+.28*t,2.34,z],[x+.57*t,1.99,z+.14]],cyan,3,.012)
  }
  route(5.29,[[-1.63,1.26,2.01],[-1.68,2.47,2.06],[-1.86,3.26,2.16],[-1.68,y,1.64],[-1.49,y,.98],[-.49,y,.92],[-.03,y,.55],[-.03,y,-.77],[-.5,y,-1.2],[-.81,y,-1.2],[-1.19,H+.605,-1.2],[-2.62,H+.605,-1.2],[-3.12,y,-1.2],[-3.62,y,-.81],[-3.62,y,1.19],[-4,y,1.6],[-4.82,y,1.6]],warm,22)
  for(let i=-1;i<=1;i++)route(5.07,[[-5.23,H+.17*i,1.6],[-5.7,H+.18*i,1.6],[-6.31,H+.34*i,1.6]],warm,4,.016)
  const beadMatrix=new T.Matrix4(),point=V(),rotation=new T.Quaternion(),scale=V(),up=V(0,1,0)
  flow=(p,t)=>{
    for(const {path,beads,g,length,r,start} of routes){
      g.visible=p>=start
      if(!g.visible)continue

      for(let i=0;i<beads.count;i++){
        const k=(i/beads.count+t*.78/length)%1
        path.getPointAt(k,point)
        rotation.setFromUnitVectors(up,path.getTangentAt(k))
        const f=.28+.72*Math.sin(k*PI)
        scale.set(r*1.48*f,Math.min(.113,length/beads.count*.29)*f,r*1.48*f)
        beads.setMatrixAt(i,beadMatrix.compose(point,rotation,scale))
      }
      beads.instanceMatrix.needsUpdate=true
    }
  }
  labelPoint=[V(-5.23,H+.32,-2.33),A(-3.31,-2.07),V(-1.9,H+.26,-.77),V(3.32,y,-2.34),V(3.5,2.89,2.48),V(-1.86,2.9,2.22)]
  const keys=[
    [-5.13,3.51,-2.5,3.15,.28,.74],
    [-4.25,3.5,-2.5,4.32,.42,1.06],
    [-3.23,3.47,-1.96,6.67,.51,1.01],
    [-1.03,3.47,-1.94,11.65,.53,.85],
    [-.81,3.39,-.44,12.7,.73,.61],
    [-.91,3.42,-.22,13.43,.78,.62],
    [-.34,1.87,0,15.72,.7,.74]
  ]
  assemble=(p,w,h)=>{
    for(const step of builds){
      const f=smooth((p-step.start)/(step.end-step.start)),o=step.o
      o.visible=f>.001
      if(!o.visible)continue
      if(step.axis)o.scale[step.axis]=f
      else if(step.geo)step.geo.setDrawRange(0,Math.round(f*24)*32*6)
      else if(!step.gate){
        o.position.copy(step.pos).addScaledVector(step.offset,1-f)
        o.scale.setScalar(smooth(f*1.62))
      }
    }
    ground.material.opacity=.61*(1-clamp(p/2.5))
    const i=Math.min(5,Math.floor(p)),mix=smooth(i===1 ? (p-i)*1.58 : p-i)
    const [x0,y0,z0,size,elev,angle]=keys[i].map((v,k)=>v+mix*(keys[i+1][k]-v))
    const target=V(x0,y0,z0)
    const ar=w/h
    const vertical=Math.max(size/ar,size*(.92-.12*smooth((p-1)/2)+.07*smooth(p-4)))
    target.y-=vertical*.029*smooth(p-3)
    renderer.shadowMap.needsUpdate=true
    camera.left=-vertical*ar/2;camera.right=-camera.left;camera.top=vertical/2;camera.bottom=-camera.top
    camera.position.copy(target).addScaledVector(V(-Math.cos(angle)*Math.cos(elev),Math.sin(elev),Math.sin(angle)*Math.cos(elev)),25)
    camera.lookAt(target)
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
  }
}

const stops=[
  ['Свежий воздух<br>в доме','Воздух поступает через наружную решётку. Фильтр задерживает пыль, а установка подаёт воздух в дом.','Откуда поступает воздух'],
  ['Воздух в каждой<br>комнате','Прокладываем воздуховоды с учётом планировки. Через потолочные диффузоры свежий воздух поступает в жилые комнаты.','Распределение воздуха'],
  ['Вентиляция<br>для всего дома','Свежий воздух поступает в гостиную, а отработанный уходит из кухни по отдельному вытяжному каналу.','Система в сборе']
]
const tags=['Наружная решётка','Фильтр притока','Вентиляционная установка','Отвод 90°','Приточный диффузор','Вытяжной клапан']
const motion=matchMedia('(prefers-reduced-motion: reduce), (max-height:520px), (max-width:319px)')
let failed=false,active=false,intersecting=true,ready=false,paused=false
const dock=$('objects'),pin=tour.querySelector('.pin'),typesBox=tour.querySelector('.types')
let distance=1,origin=0,focusPending=false
function focusTypes(){
  if(!focusPending||location.hash!=='#objects'||(active&&phase!==3))return
  $('category-title').focus({preventScroll:true})
  focusPending=false
}
function onDestination(){
  focusPending=location.hash==='#objects'
  if(focusPending)requestAnimationFrame(focusTypes)
}
window.addEventListener('hashchange',onDestination)
document.addEventListener('click',event=>{
  const link=event.target.closest('a')
  if(link?.hash==='#objects'&&!event.ctrlKey&&!event.metaKey)requestAnimationFrame(onDestination)
})
let frame=0,last=0,clock=0,position=-1,phase=-2,w=0,h=0,dirty=true
function actionLabel(){
  const text=paused?'Запустить движение воздуха':'Остановить движение воздуха'
  $('pause').title=text
  $('pause').setAttribute('aria-label',text)
  $('pause').setAttribute('aria-pressed',String(paused))
  $('pause').querySelector('path').setAttribute('d',paused?'M6 4v16l13-8Z':'M8 5v14M16 5v14')
}
$('pause').onclick=()=>{paused=!paused;actionLabel();wake()}
actionLabel()
function copyFor(p){
  const next=p<.076?-1:p<.345?0:p<.622?1:p<.905?2:3
  if(phase===next)return
  phase=next
  const types=phase===3
  tour.classList.toggle('choose',types)
  if(types)requestAnimationFrame(focusTypes)
  $('start').hidden=phase>=0
  $('explain').hidden=phase<0||types
  if(phase>=0&&!types){
    $('explain').querySelector('h2').innerHTML=stops[phase][0]+'<span>.</span>'
    $('explain').querySelector('p').textContent=stops[phase][1]
  }
  $('primary').textContent=phase===2?'Обсудить объект':'Подготовить запрос'
  $('caption').textContent=phase<0?'Модель частного дома':types?'Пример для частного дома':stops[phase][2]
  $('jump').href=types?'#services':'#objects'
  $('jump').querySelector('span').textContent=phase<0?'Прокрутите, чтобы собрать систему':types?'К услугам':'К выбору объекта'
}
function label(p){
  const i=Math.round(p),wrap=$('callout')
  const k=[0,.92,1.91,2.88,3.98,5.25][i]
  wrap.hidden=i>5||Math.abs(i-p)>.41||p<k
  if(wrap.hidden)return
  const tag=$('tag'),point=labelPoint[i].clone().project(camera)
  if(tag.textContent!==tags[i])tag.textContent=tags[i]
  const x=(point.x+1)*w/2,y=(1-point.y)*h/2
  const a=tag.offsetWidth,b=tag.offsetHeight
  const left=Math.max(8,Math.min(w-a-8,x>w*.54?x-w*.12-a:x+w*.16))
  const top=Math.max(6,Math.min(h-b-10,y-h*.21-b))
  tag.style.left=left+'px';tag.style.top=top+'px'
  const mid=left+a/2, bottom=top+b
  const dot=wrap.querySelector('circle')
  dot.setAttribute('cx',x);dot.setAttribute('cy',y)
  wrap.querySelector('path').setAttribute('d','M'+mid+' '+bottom+' v8 L'+x+' '+y)
  wrap.style.opacity=String((!i?1:smooth((p-k)/.07))*(1-smooth((p-i-.18)/.21)))
}
function visible(){return active&&intersecting&&!document.hidden}
function wake(){if(visible()&&!frame)frame=requestAnimationFrame(draw)}
function draw(now){
  frame=0
  if(!visible()||!ready)return
  const delta=Math.min(70,now-last)
  if(dirty){
    distance=Math.max(1,tour.offsetHeight-pin.offsetHeight)
    origin=scrollY+tour.getBoundingClientRect().top-document.querySelector('header').offsetHeight
  }
  const fraction=clamp((scrollY-origin)/distance)
  const moving=Math.abs(fraction-position)>.0001
  if(!moving&&!dirty&&delta<32){if(!paused)wake();return}
  last=now
  if(!paused)clock+=delta/1000
  if(moving||dirty){
    position=position<0||Math.abs(fraction-position)>.46?fraction:position+(fraction-position)*(1-Math.exp(-delta/45))
    if(Math.abs(position-fraction)<.0008)position=fraction
    copyFor(position)
    if(w!==view.clientWidth||h!==view.clientHeight){
      w=view.clientWidth;h=view.clientHeight
      if(w<1||h<1)return
      renderer.setPixelRatio(Math.min(devicePixelRatio,w<600?1.55:1.45))
      renderer.setSize(w,h,false)
    }
    const p=Math.min(6,position*7.12)
    assemble(p,w,h)
    label(p)
    document.querySelector('.legend').hidden=p<3.99
    tour.style.setProperty('--progress',position)
    const settle=smooth((position-.842)/.123)
    $('model').style.transform='translateX('+(w>500?settle*2.7:0)+'%) scale('+(1-.087*settle)+')'
    dirty=false
  }
  flow(Math.min(6,position*7.12),clock)
  renderer.render(scene,camera)
  $('still').hidden=true
  $('model').hidden=false
  if(!paused||position!==fraction)wake()
}
function configure(){
  active=!failed&&!motion.matches
  root.classList.toggle('motion',active)
  if(active)tour.prepend(dock)
  else typesBox.prepend(dock)
  onDestination()
  $('still').src=active?'grille.webp':'house.webp'
  document.querySelector('.legend').hidden=active
  if(location.hash==='#objects')requestAnimationFrame(()=>dock.scrollIntoView())
  if(!active){
    copyFor(0)
    $('model').hidden=$('callout').hidden=true
    $('still').hidden=document.querySelector('.legend').hidden=false
  }
  position=-1;dirty=true;wake()
}
function fallback(){
  failed=true
  configure()
}
$('model').addEventListener('webglcontextlost',fallback)
motion.addEventListener('change',configure)
window.addEventListener('scroll',wake,{passive:true})
window.addEventListener('resize',()=>{dirty=true;wake()})
document.addEventListener('visibilitychange',wake)
new IntersectionObserver(entries=>{
  intersecting=entries[entries.length-1].isIntersecting
  if(intersecting){dirty=true;wake()}
}).observe(tour)
configure()
function init(){
  if(ready||failed||motion.matches)return
  const script=document.createElement('script')
  script.onload=()=>{
    try{build(window.THREE);ready=true;wake()}
    catch(error){console.warn('Режим статичной модели',error);fallback()}
  }
  script.onerror=fallback
  script.src='vendor/three.min.js'
  document.head.append(script)
}
motion.addEventListener('change',()=>{if(!document.querySelector('script[src*="three.min"]'))init()})
init()
})()
