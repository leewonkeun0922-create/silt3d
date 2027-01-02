/* SILT 3D: canyon environment dressing. No terrain, collision or mission logic changes. */
(function (root) {
  "use strict";
  const TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hash = (x, z) => .5 + .5 * Math.sin(x * .071 + z * .041 + Math.sin(z * .016) * 3);
  function random(seed) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  }
  function placements(height, path, end, seed = 52761) {
    const rnd = random(seed), trees = [], rocks = [], shrubs = [];
    for (let z = -308; z <= 308; z += 8) {
      for (let x = -308; x <= 308; x += 8) {
        const px = x + (rnd() - .5) * 6, pz = z + (rnd() - .5) * 6;
        const route = path(px, pz);
        if (route.d < 30 || Math.hypot(px-end[0], pz-end[1]) < 66) continue;
        const y = height(px, pz);
        const slope = Math.hypot(height(px+2,pz)-height(px-2,pz),height(px,pz+2)-height(px,pz-2))/4;
        const density = hash(px,pz);
        const roll = rnd(), angle = rnd() * TAU, shade = .74 + rnd() * .25;
        if (route.d > 47 && y > 38 && slope < .72 && roll < .10 + .115 * density && trees.length < 530) {
          const h = 5.5 + rnd() * 6.5;
          trees.push({x:px,y:y-.18,z:pz,h,w:h*(.21+rnd()*.09),angle,shade});
        } else if (slope < 1.1 && roll > .91 && rocks.length < 260) {
          const w = .65+rnd()*1.6;
          rocks.push({x:px,y:y-.14,z:pz,h:w*(.45+rnd()*.3),w,angle,shade});
        } else if (slope < .82 && roll < .24 && shrubs.length < 420) {
          const h = .35 + rnd() * .75;
          shrubs.push({x:px,y:y-.08,z:pz,h,w:h*(1.05+rnd()),angle,shade});
        }
      }
    }
    return {trees,rocks,shrubs};
  }
  function colorTerrain(p, normals, colors, path, end) {
    for (let i=0; i<p.count; i++) {
      const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
      // Preserve the entire road, mission plateau and cliff faces.
      if (y < 16 || normals.getY(i) < .59 || path(x,z).d < 31 ||
          Math.hypot(x-end[0],z-end[1]) < 64) continue;
      const cover = clamp((normals.getY(i)-.59)*2.2,0,1)*hash(x,z)*.68;
      const j=i*3;
      colors[j]   = colors[j]*(1-cover)+.115*cover;
      colors[j+1] = colors[j+1]*(1-cover)+.154*cover;
      colors[j+2] = colors[j+2]*(1-cover)+.112*cover;
    }
  }
  function dress(stage, api, height, path, end) {
    const {Geometry, Attr, Cylinder, Rock, Material, Instances, Matrix, Color} = api;
    const data=placements(height,path,end);
    const makeGeo=(vertices)=>{
      const g=new Geometry();
      g.setAttribute("position",new Attr(vertices,3));
      g.computeVertexNormals();
      return g;
    };
    const canopy=()=>{
      const vertices=[];
      const tri=(a,b,c)=>vertices.push(...a,...b,...c);
      // Irregular overlapping evergreen bough tiers, with notched branch tips.
      for(let tier=0;tier<5;tier++){
        const y=.23+tier*.135, r=1-tier*.145, n=12, phase=tier*.67;
        const tip=[0,Math.min(1.12,y+.34),0], hub=[0,y+.065,0];
        const ring=Array.from({length:n},(_,i)=>{
          const a=phase+i*TAU/n, rr=r*(i%2? .61:1)*(.9+.1*Math.sin(i*2.7+tier));
          return [Math.cos(a)*rr,y+Math.sin(i*3.2+tier)*.038,Math.sin(a)*rr];
        });
        for(let i=0;i<n;i++){
          const a=ring[i],b=ring[(i+1)%n];
          tri(tip,b,a);tri(hub,a,b);
        }
      }
      return makeGeo(vertices);
    };
    const bush=()=>{
      const v=[];
      for(let i=0;i<9;i++){
        const a=i*TAU/9, c=Math.cos(a),s=Math.sin(a);
        v.push(-s*.16,0,c*.16,s*.16,0,-c*.16,c*.70,.78+Math.sin(i*2.4)*.18,s*.70);
        v.push(-s*.10,.06,c*.10,s*.10,.06,-c*.10,c*.28,1,s*.28);
      }
      return makeGeo(v);
    };
    const boulder=()=>{
      const g=new Rock(1,1), p=g.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
        const d=.83+.15*Math.sin(x*6.7+y*4.1+z*7.1);
        p.setXYZ(i,x*d,y*d,z*d);
      }
      g.computeVertexNormals(); return g;
    };
    function add(items,geometry,material,color,transform,name){
      if(!items.length){geometry.dispose();material.dispose();return;}
      const mesh=new Instances(geometry,material,items.length), m=new Matrix(), c=new Color(color);
      mesh.name=name;
      for(let i=0;i<items.length;i++){
        const o=items[i], t=transform(o), a=o.angle, sn=Math.sin(a),cs=Math.cos(a);
        m.set(cs*t[0],0,sn*t[2],o.x,0,t[1],0,o.y+t[3],-sn*t[0],0,cs*t[2],o.z,0,0,0,1);
        mesh.setMatrixAt(i,m);
        mesh.setColorAt(i,c.clone().multiplyScalar(o.shade));
      }
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
      mesh.receiveShadow=true; mesh.castShadow=false;
      mesh.userData.own=1;
      stage.add(mesh);
    }
    const mat=(extra={})=>new Material({color:0xffffff,roughness:.96,...extra});
    add(data.trees,new Cylinder(.055,.13,1,6),mat(),0x624d3d,o=>[o.w,o.h*.93,o.w,o.h*.465],"Nature / evergreen trunks");
    add(data.trees,canopy(),mat(),0x385346,o=>[o.w,o.h,o.w,0],"Nature / evergreen foliage");
    add(data.rocks,boulder(),mat(),0x767971,o=>[o.w,o.h,o.w,o.h*.22],"Nature / weathered stones");
    add(data.shrubs,bush(),mat({side:2}),0x687b53,o=>[o.w,o.h,o.w,0],"Nature / ground vegetation");
    return data;
  }
  root.SiltNature = Object.freeze({placements,colorTerrain,dress});
})(typeof globalThis !== "undefined" ? globalThis : window);
