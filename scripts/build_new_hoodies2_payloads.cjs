// Builds create-product payloads for the 6 new Printful hoodies added
// 2026-12 (Beyond the Known, Pure Intention, Elastic Reality, Self-Written,
// Infinite Potential, Self in Others). Images already uploaded to R2 via the
// admin upload endpoint; this just assembles the full payload shape, same
// convention as create_new_hoodies.cjs.
const fs = require('fs')
const path = require('path')

const SCRATCH =
  'C:/Users/Dgello/AppData/Local/Temp/claude/b0147d3e513e77ed/501aafd9-efb8-4267-b818-a1e7c4117703/scratchpad'

const variantsData = JSON.parse(fs.readFileSync(path.join(SCRATCH, 'new_hoodies2_variants.json'), 'utf8'))
const imageUrls = JSON.parse(fs.readFileSync(path.join(SCRATCH, 'hoodie_image_urls.json'), 'utf8'))

const SIZES = ['S', 'M', 'L', 'XL', '2XL']

const PRODUCTS = {
  'beyond-the-known': {
    printfulId: '501114436',
    name: 'Beyond the Known',
    sku: 'WITD-HOOD-BTK',
    price: 110,
    priceUSD: 85,
    priceEUR: 93,
    description: "A crowd of voices insisting it's impossible, printed on the back of someone already mid-step.",
    idea: "Every voice telling him to stay sounds exactly like the voice that would've stayed. He's not running from them — he's running from becoming one of them.",
    translations: {
      fr: {
        name: 'Au-delà du Connu',
        description:
          "Une foule de voix insistant que c'est impossible, imprimée dans le dos de quelqu'un déjà en plein saut.",
        idea: "Chaque voix qui lui dit de rester sonne exactement comme la voix de quelqu'un qui serait resté. Il ne fuit pas ces gens — il fuit l'idée de devenir l'un d'eux.",
      },
      de: {
        name: 'Jenseits des Bekannten',
        description:
          'Eine Menge Stimmen, die beharren, es sei unmöglich, gedruckt auf den Rücken von jemandem, der schon mitten im Sprung ist.',
        idea: 'Jede Stimme, die ihm sagt zu bleiben, klingt genau wie die Stimme von jemandem, der geblieben wäre. Er flieht nicht vor ihnen — er flieht davor, einer von ihnen zu werden.',
      },
      es: {
        name: 'Más Allá de lo Conocido',
        description:
          'Una multitud de voces insistiendo en que es imposible, impresa en la espalda de alguien que ya está a medio salto.',
        idea: 'Cada voz que le dice que se quede suena exactamente como la voz de alguien que se habría quedado. No huye de ellos — huye de convertirse en uno de ellos.',
      },
    },
  },
  'pure-intention': {
    printfulId: '501104037',
    name: 'Pure Intention',
    sku: 'WITD-HOOD-PIN',
    price: 110,
    priceUSD: 85,
    priceEUR: 93,
    description: 'The body is drawn like a marionette. The hands pulling the strings are drawn inside its own head.',
    idea: "Nobody else is holding the strings. The relief and the terror of that are the same discovery.",
    translations: {
      fr: {
        name: 'Intention Pure',
        description:
          'Le corps est dessiné comme une marionnette. Les mains qui tirent les fils sont dessinées à l\'intérieur de sa propre tête.',
        idea: 'Personne d\'autre ne tient les fils. Le soulagement et la terreur de cette découverte sont les mêmes.',
      },
      de: {
        name: 'Reine Absicht',
        description:
          'Der Körper ist wie eine Marionette gezeichnet. Die Hände, die an den Fäden ziehen, sind im eigenen Kopf gezeichnet.',
        idea: 'Niemand sonst hält die Fäden. Die Erleichterung und das Entsetzen dieser Entdeckung sind ein und dasselbe.',
      },
      es: {
        name: 'Intención Pura',
        description:
          'El cuerpo está dibujado como una marioneta. Las manos que tiran de los hilos están dibujadas dentro de su propia cabeza.',
        idea: 'Nadie más sostiene los hilos. El alivio y el terror de ese descubrimiento son la misma cosa.',
      },
    },
  },
  'elastic-reality': {
    printfulId: '501038623',
    name: 'Elastic Reality',
    sku: 'WITD-HOOD-ELR',
    price: 110,
    priceUSD: 85,
    priceEUR: 93,
    description: 'Rows of the same figure walk in place while one pair of hands tears the grid wide open.',
    idea: "Everyone else in the loop is walking the same direction, same pace, same blank stare. He's not special for noticing the grid can bend — he's just the one who actually pulled instead of just noticing.",
    translations: {
      fr: {
        name: 'Réalité Élastique',
        description:
          'Des rangées de la même silhouette marchent sur place pendant qu\'une paire de mains déchire la grille.',
        idea: "Tous les autres dans la boucle marchent dans la même direction, au même rythme, le même regard vide. Il n'est pas spécial d'avoir remarqué que la grille pouvait plier — il est juste le seul à avoir vraiment tiré au lieu de juste remarquer.",
      },
      de: {
        name: 'Elastische Realität',
        description:
          'Reihen derselben Figur gehen auf der Stelle, während ein Paar Hände das Raster weit aufreißt.',
        idea: 'Alle anderen in der Schleife gehen in dieselbe Richtung, im selben Tempo, mit demselben leeren Blick. Er ist nicht besonders, weil er bemerkt hat, dass sich das Raster biegen lässt — er ist nur derjenige, der tatsächlich gezogen hat, statt es nur zu bemerken.',
      },
      es: {
        name: 'Realidad Elástica',
        description:
          'Filas de la misma figura caminan en el mismo sitio mientras un par de manos desgarra la cuadrícula.',
        idea: 'Todos los demás en el bucle caminan en la misma dirección, al mismo ritmo, con la misma mirada vacía. No es especial por notar que la cuadrícula puede doblarse — es simplemente el único que realmente tiró en lugar de solo notarlo.',
      },
    },
  },
  'self-written': {
    printfulId: '500713648',
    name: 'Self-Written',
    sku: 'WITD-HOOD-SLW',
    price: 110,
    priceUSD: 85,
    priceEUR: 93,
    description: 'A hand writes a smaller hand, writing a smaller hand, writing a smaller hand.',
    idea: "Somewhere in that loop is the uncomfortable part: if you're the author all the way down, there's no draft you get to blame on someone else.",
    translations: {
      fr: {
        name: 'Auto-Écrit',
        description: 'Une main écrit une main plus petite, qui écrit une main plus petite, qui écrit une main plus petite.',
        idea: "Quelque part dans cette boucle se trouve la partie inconfortable : si vous êtes l'auteur jusqu'au bout, il n'y a pas de brouillon que vous puissiez reprocher à quelqu'un d'autre.",
      },
      de: {
        name: 'Selbstgeschrieben',
        description:
          'Eine Hand schreibt eine kleinere Hand, die eine kleinere Hand schreibt, die eine kleinere Hand schreibt.',
        idea: 'Irgendwo in dieser Schleife liegt der unbequeme Teil: Wenn du bis ganz unten der Autor bist, gibt es keinen Entwurf, den du jemand anderem anlasten kannst.',
      },
      es: {
        name: 'Autoescrito',
        description:
          'Una mano escribe una mano más pequeña, que escribe una mano más pequeña, que escribe una mano más pequeña.',
        idea: 'En algún lugar de ese bucle está la parte incómoda: si eres el autor hasta el final, no hay borrador que puedas culpar a otra persona.',
      },
    },
  },
  'infinite-potential': {
    printfulId: '500652633',
    name: 'Infinite Potential',
    sku: 'WITD-HOOD-INP',
    price: 126,
    priceUSD: 97,
    priceEUR: 106,
    description: 'The old tree remembers being the seedling. The seedling is already dreaming of the tree.',
    idea: 'Nothing here changed between the two — same roots, same red cloth, just more time. The seed was never the small version of the tree. It was the whole thing, waiting.',
    translations: {
      fr: {
        name: 'Potentiel Infini',
        description: "Le vieil arbre se souvient d'avoir été la pousse. La pousse rêve déjà d'être l'arbre.",
        idea: "Rien n'a changé entre les deux — mêmes racines, même tissu rouge, juste plus de temps. La graine n'a jamais été la petite version de l'arbre. Elle était déjà tout l'arbre, en attente.",
      },
      de: {
        name: 'Unendliches Potenzial',
        description: 'Der alte Baum erinnert sich, der Spross gewesen zu sein. Der Spross träumt schon davon, der Baum zu sein.',
        idea: 'Zwischen den beiden hat sich nichts verändert — gleiche Wurzeln, gleiches rotes Tuch, nur mehr Zeit. Der Samen war nie die kleine Version des Baumes. Er war schon das Ganze, wartend.',
      },
      es: {
        name: 'Potencial Infinito',
        description: 'El árbol viejo recuerda haber sido el brote. El brote ya sueña con ser el árbol.',
        idea: 'Nada cambió entre los dos — las mismas raíces, la misma tela roja, solo más tiempo. La semilla nunca fue la versión pequeña del árbol. Ya era el todo, esperando.',
      },
    },
  },
  'self-in-others': {
    printfulId: '498767106',
    name: 'Self in Others',
    sku: 'WITD-HOOD-SIO',
    price: 110,
    priceUSD: 85,
    priceEUR: 93,
    description: 'A dozen faces — old, newborn, laughing, grieving — arranged around one face at rest.',
    idea: "The calm one in the center isn't separate from the crowd of faces around it. It's what's left when you stop needing to be only one of them at a time.",
    translations: {
      fr: {
        name: 'Soi dans les Autres',
        description: 'Une douzaine de visages — vieux, nouveau-né, riant, pleurant — disposés autour d\'un visage au repos.',
        idea: "Celui qui est calme au centre n'est pas séparé de la foule de visages qui l'entoure. C'est ce qui reste quand on arrête d'avoir besoin d'être un seul d'entre eux à la fois.",
      },
      de: {
        name: 'Das Selbst in Anderen',
        description: 'Ein Dutzend Gesichter — alt, neugeboren, lachend, trauernd — angeordnet um ein ruhendes Gesicht.',
        idea: 'Das ruhige Gesicht in der Mitte ist nicht getrennt von der Menge der Gesichter um es herum. Es ist das, was übrig bleibt, wenn man aufhört, nur eines von ihnen gleichzeitig sein zu müssen.',
      },
      es: {
        name: 'El Yo en los Otros',
        description: 'Una docena de rostros — viejo, recién nacido, riendo, llorando — dispuestos alrededor de un rostro en calma.',
        idea: 'El rostro calmado en el centro no está separado de la multitud de rostros que lo rodean. Es lo que queda cuando dejas de necesitar ser solo uno de ellos a la vez.',
      },
    },
  },
}

function main() {
  const payloads = []
  for (const [slug, def] of Object.entries(PRODUCTS)) {
    const urls = imageUrls[slug]
    const colors = Object.keys(urls)
    const firstColor = colors[0]

    const imagesByColor = {}
    for (const c of colors) {
      imagesByColor[c] = [urls[c].front, urls[c].back]
    }

    const variants = variantsData[def.printfulId].variants
    const providerVariantMappings = {}
    for (const v of variants) {
      if (colors.includes(v.color)) providerVariantMappings[`${v.color}-${v.size}`] = String(v.id)
    }

    const payload = {
      name: def.name,
      slug,
      description: def.description,
      idea: def.idea,
      translations: def.translations,
      price: def.price,
      priceUSD: def.priceUSD,
      priceEUR: def.priceEUR,
      currency: 'CAD',
      category: 'Hoodies',
      collection: 'First Drop',
      images: [urls[firstColor].front, urls[firstColor].back],
      hoverImage: urls[firstColor].back,
      imagesByColor,
      colors,
      sizes: SIZES,
      availableSizes: SIZES,
      materials: '100% cotton, 10oz fleece',
      fit: 'Unisex, true to size',
      careInstructions: 'Machine wash cold, inside out. Do not iron on print/embroidery.',
      sku: def.sku,
      tags: [],
      featured: false,
      new: true,
      bestseller: false,
      availability: 'in_stock',
      fulfillmentProvider: 'printful',
      providerProductId: def.printfulId,
      providerVariantMappings,
    }

    const expectedVariants = colors.length * SIZES.length
    const gotVariants = Object.keys(providerVariantMappings).length
    if (gotVariants !== expectedVariants) {
      console.error(`WARNING ${slug}: expected ${expectedVariants} variant mappings, got ${gotVariants}`)
    }

    payloads.push(payload)
  }
  const outPath = path.join(__dirname, '_new_hoodies2_payloads.json')
  fs.writeFileSync(outPath, JSON.stringify(payloads, null, 2))
  console.log(`Wrote ${payloads.length} payloads to ${outPath}`)
  for (const p of payloads) {
    console.log(`- ${p.name} (${p.slug}): ${p.colors.length} colors, ${Object.keys(p.providerVariantMappings).length} variants, $${p.price} CAD`)
  }
}

main()
