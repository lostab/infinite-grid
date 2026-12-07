// GET /api/cell?x=:x&y=:y
export async function GET(request, env, ctx) {
  const { searchParams } = new URL(request.url);
  const x = parseInt(searchParams.get('x'), 10);
  const y = parseInt(searchParams.get('y'), 10);

  if (!x || !y) {
    return new Response(JSON.stringify({ error: 'Missing x or y parameter' }), { status: 400 });
  }

  try {
    const db = env.DB;
    const row = await db.execute(
      'SELECT * FROM cells WHERE x = ? AND y = ?',
      [x, y]
    );

    if (row.length === 0) {
      return new Response(JSON.stringify({ cell: null }), { status: 200 });
    }

    return new Response(JSON.stringify({ cell: row[0] }), { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}

// POST /api/cell
export async function POST(request, env, ctx) {
  try {
    const body = await request.json();
    const { x, y, imageFile, link } = body;

    if (!x || !y || !imageFile) {
      return new Response(JSON.stringify({ error: 'Missing x, y or imageFile' }), { status: 400 });
    }

    // 1. Upload image to R2
    const BUCKET = env.BUCKET;
    const imageName = `grid-${Date.now()}-${x}-${y}.png`;
    const imageResponse = await fetch(imageFile);
    const imageArrayBuffer = await imageResponse.arrayBuffer();

    await BUCKET.put(imageName, imageArrayBuffer, {
      http: {
        contentType: 'image/png',
        metadata: { x: String(x), y: String(y) }
      }
    });

    // 2. Get image URL from R2
    const imageUrl = `https://${BUCKET.name}.r2.cloudflarestorage.com/${imageName}`;

    // 2. Save to D1 database
    const db = env.DB;
    await db.execute(
      `INSERT INTO cells (x, y, image_url, link, owner, block_height)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [x, y, imageUrl, link, '匿名用户', 1]
    );

    return new Response(JSON.stringify({ success: true, cell: { x, y, image_url: imageUrl, link } }), { status: 200 });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
}