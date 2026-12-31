// For symmetry tests only, reflect the left masseter line and its section in
// the skull frame. Real attachment surfaces are independently reconstructed.
module.exports=function paired(model,opposite=model){
  const parts=new Map(model.parts),m=model.frames.get('skull');
  const flip=m.clone().scale(new THREE.Vector3(-1,1,1)).multiply(m.clone().invert());
  const left=opposite.parts.get('Lmasseter'),right=parts.get('Rmasseter');
  parts.set('Rmasseter',{...right,muscle:left.muscle,points:left.points.map(p=>p.clone().applyMatrix4(flip))});
  return {...model,parts};
};
