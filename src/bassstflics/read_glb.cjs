const fs = require('fs');

try {
  const data = fs.readFileSync('public/models/plan site new.glb');
  
  // A simple hacky way to find strings in the binary file
  // This is not a proper GLB parser, but it works to extract names!
  const text = data.toString('utf-8');
  
  // Find all JSON-like string keys in the GLTF JSON chunk
  const jsonStart = text.indexOf('JSON');
  if (jsonStart !== -1) {
    const chunkLength = data.readUInt32LE(jsonStart - 4);
    const jsonStr = data.toString('utf-8', jsonStart + 4, jsonStart + 4 + chunkLength);
    const gltf = JSON.parse(jsonStr);
    
    if (gltf.nodes) {
      const names = gltf.nodes.map(n => n.name).filter(n => n);
      console.log(names.join('\n'));
    }
  } else {
    console.log("JSON chunk not found");
  }
} catch (e) {
  console.error("Error reading GLB:", e);
}
