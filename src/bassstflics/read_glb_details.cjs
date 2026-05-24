const fs = require('fs');

try {
  const data = fs.readFileSync('public/models/plan site fx.glb');
  const text = data.toString('utf-8');
  
  const jsonStart = text.indexOf('JSON');
  if (jsonStart !== -1) {
    const chunkLength = data.readUInt32LE(jsonStart - 4);
    const jsonStr = data.toString('utf-8', jsonStart + 4, jsonStart + 4 + chunkLength);
    const gltf = JSON.parse(jsonStr);
    
    console.log("Nodes count:", gltf.nodes ? gltf.nodes.length : 0);
    
    if (gltf.nodes) {
      gltf.nodes.forEach((node, index) => {
        const hasMesh = node.mesh !== undefined;
        const pos = node.translation || [0, 0, 0];
        const scale = node.scale || [1, 1, 1];
        if (hasMesh || node.name) {
          console.log(`Node ${index}: Name="${node.name || 'unnamed'}" Mesh=${node.mesh} Pos=[${pos.join(', ')}] Scale=[${scale.join(', ')}]`);
        }
      });
    }
  } else {
    console.log("JSON chunk not found");
  }
} catch (e) {
  console.error("Error reading GLB:", e);
}
