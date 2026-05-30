import fs from 'fs';

const filePath = 'public/models/bugatti_bolide_2024.glb';

function searchExhaustNodes() {
  const fileBuffer = fs.readFileSync(filePath);
  const chunkLength = fileBuffer.readUInt32LE(12);
  const jsonString = fileBuffer.toString('utf8', 20, 20 + chunkLength);
  const gltfJson = JSON.parse(jsonString);

  console.log('--- Searching for Exhaust / Pipe / Rear nodes ---');
  gltfJson.nodes.forEach((node, idx) => {
    const name = (node.name || '').toLowerCase();
    if (name.includes('exhaust') || name.includes('pipe') || name.includes('muffler') || name.includes('rear') || name.includes('bumper')) {
      console.log(`Node ${idx}: "${node.name}"`, node.translation ? `Translation: ${node.translation}` : '');
    }
  });
}

searchExhaustNodes();
