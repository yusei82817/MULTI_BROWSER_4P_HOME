import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";
(() => {
 const host=document.getElementById("mansion-3d"); if(!host)return;
 const scene=new THREE.Scene(); scene.background=new THREE.Color(0x090e18); scene.fog=new THREE.FogExp2(0x090e18,.027);
 const camera=new THREE.PerspectiveCamera(76,1,.1,160); camera.position.set(0,1.68,7);
 const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:"high-performance"});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5)); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.12; host.prepend(renderer.domElement);
 scene.add(new THREE.HemisphereLight(0x9caac4,0x21170f,1.15));
 const moon=new THREE.DirectionalLight(0x9aaccb,1.2); moon.position.set(-8,12,5); moon.castShadow=true; moon.shadow.mapSize.set(1024,1024); scene.add(moon);
 const mats={wall:new THREE.MeshStandardMaterial({color:0x34323a,roughness:.92}),floor:new THREE.MeshStandardMaterial({color:0x44372c,roughness:.78}),ceiling:new THREE.MeshStandardMaterial({color:0x191d27}),wood:new THREE.MeshStandardMaterial({color:0x241912,roughness:.7}),trim:new THREE.MeshStandardMaterial({color:0x9b784e}),glass:new THREE.MeshStandardMaterial({color:0x273b50,emissive:0x172c42,emissiveIntensity:.6}),dark:new THREE.MeshStandardMaterial({color:0x10131b})};
 function box(w,h,d,mat,x,y,z,shadow=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.castShadow=shadow;m.receiveShadow=true;scene.add(m);return m;}
 function room(x,z,w,d){box(w,.25,d,mats.floor,x,-.13,z);box(w,.2,d,mats.ceiling,x,4.2,z,false);box(w,4.2,.22,mats.wall,x,2.1,z-d/2);box(.22,4.2,d,mats.wall,x-w/2,2.1,z);box(.22,4.2,d,mats.wall,x+w/2,2.1,z);box(w*.34,4.2,.22,mats.wall,x-w*.33,2.1,z+d/2);box(w*.34,4.2,.22,mats.wall,x+w*.33,2.1,z+d/2);box(w*.32,.85,.22,mats.wall,x,3.775,z+d/2);}
 room(0,0,10,12);room(-10,-1,10,7);room(10,-1,10,7);room(0,-14,10,10);room(0,10,10,8);
 box(10,.24,5,mats.floor,-10,0,-8,false);box(10,.24,5,mats.floor,10,0,-8,false);box(10,.24,3,mats.floor,0,0,-8,false);
 for(let x=-4.7;x<=4.8;x+=2.35){box(.12,.18,11.6,mats.trim,x,.16,0,false);box(.12,.18,11.6,mats.trim,x,4.02,0,false);}
 for(const x of [-4.7,4.7])for(const z of [-5.7,5.7]){box(.38,4,.38,mats.wood,x,2,z);box(.58,.18,.58,mats.trim,x,3.95,z);}
 for(const x of [-4.88,4.88]){box(.06,2.4,1.5,mats.glass,x,2.5,-2.2,false);box(.12,2.55,.08,mats.trim,x,2.5,-2.2,false);}
 box(2.15,3.1,.22,mats.wood,0,1.55,-5.85);box(.08,3.2,.12,mats.trim,-1.12,1.6,-5.85,false);box(.08,3.2,.12,mats.trim,1.12,1.6,-5.85,false);
 for(const x of [7.2,12.8]){box(.5,2.5,3,mats.wood,x,1.25,-1.1);for(let y=.55;y<2.3;y+=.55)box(.58,.06,3.08,mats.trim,x,y,-1.1,false);for(let i=0;i<14;i++)box(.16,.38,.24,new THREE.MeshStandardMaterial({color:[0x6b3431,0x394a56,0x9a7447,0x343a32][i%4]}),x-.18+(i%3)*.17,.82+Math.floor(i/7)*.7,-2.25+(i%2)*2.2,false);}
 box(2.2,.16,1.1,mats.wood,10,1,-4);
 for(const [x,z] of [[-4.5,-4],[4.5,-4],[-4.5,4],[4.5,4],[-10,-2],[10,-2],[0,-17]]){const lamp=new THREE.PointLight(0xe6ad70,5.5,9,2);lamp.position.set(x,3.1,z);scene.add(lamp);box(.22,.32,.18,mats.trim,x,3.1,z,false);}
 for(let i=0;i<9;i++)box(2.8,.22,.55,mats.wood,0,.15+i*.23,12.7-i*.75);
 for(const [x,z] of [[-4.87,1.2],[4.87,1.2],[-9.8,-2],[9.8,-2]]){box(.12,1.35,.95,mats.trim,x,2.55,z,false);box(.08,1.12,.72,mats.dark,x+(x<0?.07:-.07),2.55,z,false);}
 const keys=new Set();let yaw=0,pitch=0,locked=false,active=false;const velocity=new THREE.Vector3(),direction=new THREE.Vector3(),clock=new THREE.Clock();
 const destinations={"エントランスホール":[0,7],"西側廊下":[-10,-1],"書斎":[10,-1],"地下室":[0,13]};
 function resize(){const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}
 new ResizeObserver(resize).observe(host);resize();
 window.addEventListener("keydown",e=>{if(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.code))e.preventDefault();keys.add(e.code);});
 window.addEventListener("keyup",e=>keys.delete(e.code));
 renderer.domElement.addEventListener("click",()=>{if(active&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock?.();});
 document.addEventListener("pointerlockchange",()=>{locked=document.pointerLockElement===renderer.domElement;host.classList.toggle("is-locked",locked);document.getElementById("enter-3d").classList.toggle("hidden",locked);});
 document.addEventListener("mousemove",e=>{if(!locked)return;yaw-=e.movementX*.0022;pitch=Math.max(-1.15,Math.min(1.15,pitch-e.movementY*.002));});
 document.getElementById("enter-3d").addEventListener("click",()=>{active=true;document.getElementById("enter-3d").classList.add("hidden");renderer.domElement.requestPointerLock?.();});
 function goTo(name){const p=destinations[name];if(!p)return;camera.position.set(p[0],1.68,p[1]);yaw=0;}
 function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);if(active){const f=(keys.has("KeyW")||keys.has("ArrowUp")?1:0)-(keys.has("KeyS")||keys.has("ArrowDown")?1:0),s=(keys.has("KeyD")?1:0)-(keys.has("KeyA")?1:0),turn=(keys.has("ArrowRight")?1:0)-(keys.has("ArrowLeft")?1:0);yaw-=turn*dt*1.65;direction.set(-Math.sin(yaw),0,-Math.cos(yaw));const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));velocity.set(0,0,0).addScaledVector(direction,f).addScaledVector(right,s);if(velocity.lengthSq()>0)velocity.normalize().multiplyScalar(dt*3.4);const nx=camera.position.x+velocity.x,nz=camera.position.z+velocity.z;if(Math.abs(nx)<15.2)camera.position.x=nx;if(nz>-21&&nz<17)camera.position.z=nz;camera.rotation.order="YXZ";camera.rotation.y=yaw;camera.rotation.x=pitch;}renderer.render(scene,camera);}
 animate();document.getElementById("three-loading").textContent="THREE.JS · REALTIME 3D";
 window.Mansion3D={start(){active=true;resize();},goTo};
})();