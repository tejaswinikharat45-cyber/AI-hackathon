export type Category = string;

/** Every category a customer can browse, with the emoji shown until real photos arrive. */
export const CATEGORY_META: { name: string; emoji: string }[] = [
  { name: "Burger", emoji: "🍔" },
  { name: "Pizza", emoji: "🍕" },
  { name: "Biryani", emoji: "🍛" },
  { name: "Cake", emoji: "🎂" },
  { name: "Shawarma", emoji: "🌯" },
  { name: "Desserts", emoji: "🍮" },
  { name: "Fries", emoji: "🍟" },
  { name: "Grilled Chicken", emoji: "🍗" },
  { name: "Chicken Fried Rice", emoji: "🍚" },
  { name: "Fruit Bowl", emoji: "🍉" },
  { name: "Chicken Biryani", emoji: "🍲" },
  { name: "Pav Bhaji", emoji: "🥘" },
  { name: "Chicken Curries", emoji: "🥣" },
  { name: "Waffles", emoji: "🧇" },
  { name: "Paneer", emoji: "🧀" },
  { name: "Tandoori Chicken", emoji: "🍖" },
  { name: "Butter Chicken", emoji: "🍛" },
  { name: "Samosa", emoji: "🥠" },
  { name: "Chinese", emoji: "🥡" },
  { name: "North Indian", emoji: "🫕" },
  { name: "Chaat", emoji: "🥗" },
  { name: "Tea", emoji: "🍵" },
  { name: "Rolls", emoji: "🥙" },
  { name: "Pasta", emoji: "🍝" },
  { name: "Ice Cream", emoji: "🍨" },
  { name: "Sweets", emoji: "🍬" },
  { name: "Sandwich", emoji: "🥪" },
  { name: "Momo", emoji: "🥟" },
  { name: "Vada Pav", emoji: "🥔" },
  { name: "Noodles", emoji: "🍜" },
  { name: "Fried Rice", emoji: "🍚" },
  { name: "Dosa", emoji: "🥞" },
  { name: "Fish", emoji: "🐟" },
  { name: "Dal Khichdi", emoji: "🍲" },
  { name: "Tiramisu", emoji: "🍰" },
  { name: "Soup", emoji: "🥣" },
  { name: "Coffee", emoji: "☕" },
  { name: "Kebabs", emoji: "🍢" },
  { name: "Poha", emoji: "🥘" },
  { name: "Bowl", emoji: "🥗" },
  { name: "Mutton", emoji: "🥩" },
  { name: "Paratha", emoji: "🫓" },
  { name: "Idli", emoji: "🍘" },
  { name: "Veg Meal", emoji: "🥬" },
  { name: "Rasmalai", emoji: "🥛" },
  { name: "Pani Puri", emoji: "🧆" },
  { name: "Wings", emoji: "🍗" },
  { name: "Donut", emoji: "🍩" },
  { name: "Bengali", emoji: "🐠" },
  { name: "Pastry", emoji: "🧁" },
  { name: "Thali", emoji: "🍽️" },
  { name: "Aloo Paratha", emoji: "🥔" },
  { name: "Chole Bhature", emoji: "🫘" },
  { name: "Maggi", emoji: "🍜" },
  { name: "Tacos", emoji: "🌮" },
  { name: "Cheesecake", emoji: "🍰" },
  { name: "Shake", emoji: "🥤" },
  { name: "Dal Pulao", emoji: "🍚" },
  { name: "Burrito", emoji: "🌯" },
  { name: "Bakery", emoji: "🥐" },
  { name: "Meals", emoji: "🍱" },
  { name: "Fast Food", emoji: "🌭" },
  { name: "South Indian", emoji: "🍛" },
];

export const CATEGORIES: string[] = CATEGORY_META.map((c) => c.name);
export const categoryEmoji = (name: string) => CATEGORY_META.find((c) => c.name === name)?.emoji ?? "🍽️";

/** Shown first on Home and as quick chips on Browse. */
export const POPULAR_CATEGORIES = ["Pizza", "Biryani", "Cake", "Momo", "Pav Bhaji", "Desserts", "Bakery", "Thali", "Sandwich", "Rolls", "Fries", "Vada Pav"];

/** Drawn illustration, an emoji placeholder, or a real photo (`img:/food/...`). */
export type ArtKind = "brownie" | "burger" | "dosa" | "bakery" | "thali" | "pizza" | `emoji:${string}` | `img:${string}`;

export interface Listing {
  id: string;
  name: string;
  vendor: string;
  area: string;
  category: Category;
  veg: boolean;
  art: ArtKind;
  tint: string; // legacy, unused by the current design
  rating: number;
  reviews: number;
  price: number;
  originalPrice: number;
  stock: number; // available quantity at seed time
  distanceKm: number;
  pickupStart: string; // 24h "HH:mm"
  pickupEnd: string;
  description: string;
  contains: string[];
  allergens: string;
  preparedAt: string;
  bestBefore: string;
}

const RAW: Omit<Listing, "rating" | "reviews">[] = [
  {
    id: "brownie-box",
    name: "Belgian Chocolate Brownie Box",
    vendor: "Cocoa Crumbs",
    area: "Indiranagar",
    category: "Desserts",
    veg: true,
    art: "img:/food/brownie-box.jpg",
    tint: "#e8d3c3",
    price: 79,
    originalPrice: 160,
    stock: 3,
    distanceKm: 0.8,
    pickupStart: "19:00",
    pickupEnd: "21:00",
    description: "A box of six fudgy Belgian chocolate brownies with chocolate and white-chocolate drizzle, baked this morning. Perfect with chai.",
    contains: ["6 brownies", "Chocolate drizzle", "Walnut topping"],
    allergens: "Contains gluten, dairy, eggs and tree nuts.",
    preparedAt: "Today, 9:00 AM",
    bestBefore: "Today, 11:00 PM",
  },
  {
    id: "bakery-bag",
    name: "Assorted Bakery Surprise Bag",
    vendor: "The Daily Loaf",
    area: "HSR Layout",
    category: "Bakery",
    veg: true,
    art: "img:/food/bakery-bag.jpg",
    tint: "#f6dfb8",
    price: 89,
    originalPrice: 180,
    stock: 5,
    distanceKm: 3.4,
    pickupStart: "20:00",
    pickupEnd: "21:30",
    description: "A mixed bag of today's unsold breads, buns and pastries. Contents vary daily.",
    contains: ["Bread loaf or buns", "2 pastries", "1 savoury puff"],
    allergens: "Contains gluten, dairy and eggs. May contain nuts.",
    preparedAt: "Today, 6:00 AM",
    bestBefore: "Tomorrow, 8:00 AM",
  },
  {
    id: "veg-thali",
    name: "Home-style Veg Thali Box",
    vendor: "Annapurna Meals",
    area: "Malleshwaram",
    category: "Thali",
    veg: true,
    art: "img:/food/veg-thali.jpg",
    tint: "#f9e3c9",
    price: 119,
    originalPrice: 250,
    stock: 8,
    distanceKm: 4.6,
    pickupStart: "21:00",
    pickupEnd: "22:30",
    description: "A full meal in one tray: jeera rice, paneer curry, creamy dal, rotis, crunchy onion and cucumber salad and spicy chutney powder.",
    contains: ["Jeera rice", "Paneer curry", "Creamy dal", "Rotis", "Salad", "Chutney powder"],
    allergens: "Contains gluten and dairy.",
    preparedAt: "Today, 1:00 PM",
    bestBefore: "Today, 10:30 PM",
  },
  {
    id: "pizza-duo",
    name: "Margherita Pizza Slice Duo",
    vendor: "Crust & Co",
    area: "Whitefield",
    category: "Pizza",
    veg: true,
    art: "img:/food/cheese-pizza.jpg",
    tint: "#fbd9cf",
    price: 70,
    originalPrice: 150,
    stock: 7,
    distanceKm: 6.3,
    pickupStart: "21:30",
    pickupEnd: "23:00",
    description: "Two big slices of wood-fired margherita, reheated fresh when you collect.",
    contains: ["2 pizza slices", "Oregano & chilli flakes"],
    allergens: "Contains gluten and dairy.",
    preparedAt: "Today, 7:00 PM",
    bestBefore: "Today, 11:30 PM",
  },
];

/** Compact builder for the extra sample listings (emoji art until real photos arrive). */
type Extra = Pick<Listing, "id" | "name" | "vendor" | "area" | "category" | "veg" | "price" | "originalPrice" | "stock" | "distanceKm" | "description"> & {
  emoji?: string; // placeholder until a real photo is supplied
  image?: string; // path under /public, e.g. "/food/idli-sambar.jpg"
  contains: string[];
  pickup?: [string, string];
  allergens?: string;
};

const extra = (e: Extra): Omit<Listing, "rating" | "reviews"> => ({
  id: e.id,
  name: e.name,
  vendor: e.vendor,
  area: e.area,
  category: e.category,
  veg: e.veg,
  art: e.image ? `img:${e.image}` : `emoji:${e.emoji ?? "🍽️"}`,
  tint: "#fff4e4",
  price: e.price,
  originalPrice: e.originalPrice,
  stock: e.stock,
  distanceKm: e.distanceKm,
  pickupStart: e.pickup?.[0] ?? "20:00",
  pickupEnd: e.pickup?.[1] ?? "22:00",
  description: e.description,
  contains: e.contains,
  allergens: e.allergens ?? "Please ask the kitchen about allergens when you collect.",
  preparedAt: "Today, 4:00 PM",
  bestBefore: "Today, 10:30 PM",
});

const EXTRAS = [
  extra({ id: "chicken-biryani", name: "Hyderabadi Chicken Biryani", vendor: "Dum Pukht Kitchen", area: "Frazer Town", category: "Chicken Biryani", veg: false, image: "/food/chicken-biryani.jpg", price: 129, originalPrice: 280, stock: 5, distanceKm: 2.8, pickup: ["21:00", "22:30"], description: "Slow-cooked dum biryani with tender chicken, served with raita and mirchi ka salan.", contains: ["Chicken biryani", "Raita", "Salan"], allergens: "Contains dairy and nuts." }),
  extra({ id: "veg-biryani", name: "Veg Dum Biryani Box", vendor: "Dum Pukht Kitchen", area: "Frazer Town", category: "Biryani", veg: true, image: "/food/veg-biryani.jpg", price: 99, originalPrice: 220, stock: 6, distanceKm: 2.8, pickup: ["21:00", "22:30"], description: "Fragrant basmati layered with seasonal vegetables and saffron.", contains: ["Veg biryani", "Raita"] }),
  extra({ id: "choc-cake", name: "Chocolate Truffle Cake Slices", vendor: "Sugar & Spice", area: "Indiranagar", category: "Cake", veg: true, image: "/food/choc-cake.jpg", price: 89, originalPrice: 190, stock: 4, distanceKm: 0.9, pickup: ["20:00", "21:30"], description: "Two rich chocolate truffle cake slices with silky ganache, from today's bake.", contains: ["2 cake slices"], allergens: "Contains gluten, dairy and eggs." }),
  extra({ id: "shawarma-duo", name: "Chicken Shawarma Roll Duo", vendor: "Arabian Nights", area: "Koramangala", category: "Shawarma", veg: false, image: "/food/chicken-wrap.jpg", price: 89, originalPrice: 180, stock: 6, distanceKm: 1.4, pickup: ["22:00", "23:30"], description: "Two juicy chicken shawarma rolls with garlic sauce and pickles.", contains: ["2 shawarma rolls", "Garlic sauce"], allergens: "Contains gluten, sesame and dairy." }),
  extra({ id: "pav-bhaji", name: "Butter Pav Bhaji Plate", vendor: "Chowpatty Corner", area: "Basavanagudi", category: "Pav Bhaji", veg: true, image: "/food/pav-bhaji.jpg", price: 69, originalPrice: 140, stock: 8, distanceKm: 3.1, pickup: ["20:30", "22:00"], description: "Spicy mashed-vegetable bhaji with peas, two soft buttered pav and a crunchy onion and green chutney side.", contains: ["Bhaji with peas", "2 buttered pav", "Onion & chutney"], allergens: "Contains gluten and dairy." }),
  extra({ id: "veg-momos", name: "Steamed Veg Momos (7 pcs)", vendor: "Himalayan Bites", area: "HSR Layout", category: "Momo", veg: true, image: "/food/veg-momos.jpg", price: 59, originalPrice: 130, stock: 7, distanceKm: 3.6, pickup: ["19:30", "21:00"], description: "Seven soft steamed momos with spicy red chutney and spring onions.", contains: ["7 momos", "Red chutney"], allergens: "Contains gluten and soy." }),
  extra({ id: "samosa-chaat", name: "Samosa Chaat Combo", vendor: "Chaat Gali", area: "Malleshwaram", category: "Samosa", veg: true, image: "/food/samosa-chaat.jpg", price: 49, originalPrice: 110, stock: 9, distanceKm: 4.4, pickup: ["18:30", "20:00"], description: "Crispy samosas crushed over spicy chole, topped with curd, green chutney, onions and sev.", contains: ["Samosas", "Chole", "Curd & chutneys", "Sev"], allergens: "Contains gluten and dairy." }),
  extra({ id: "vada-pav", name: "Vada Pav Duo", vendor: "Mumbai Express", area: "BTM Layout", category: "Vada Pav", veg: true, image: "/food/vada-pav.jpg", price: 39, originalPrice: 90, stock: 10, distanceKm: 3.9, pickup: ["18:00", "20:00"], description: "Two hot vada pavs with a bowl of dry garlic chutney and fried green chillies.", contains: ["2 vada pav", "Dry garlic chutney", "Fried green chilli"], allergens: "Contains gluten." }),
  extra({ id: "classic-fries", name: "Classic French Fries", vendor: "Burger House", area: "Koramangala", category: "Fries", veg: true, image: "/food/classic-fries.jpg", price: 59, originalPrice: 120, stock: 6, distanceKm: 1.2, pickup: ["18:00", "20:00"], description: "A big basket of golden, crispy fries, salted and served hot.", contains: ["Large fries", "Ketchup"] }),
  extra({ id: "loaded-fries", name: "Loaded Fries with Pulled Chicken", vendor: "Fry Factory", area: "Indiranagar", category: "Fries", veg: false, image: "/food/loaded-fries.jpg", price: 129, originalPrice: 260, stock: 4, distanceKm: 1.0, pickup: ["21:00", "22:30"], description: "Thick-cut fries topped with BBQ pulled chicken, crunchy slaw and spring onions.", contains: ["Thick-cut fries", "Pulled chicken", "Slaw", "BBQ sauce"], allergens: "Contains egg, dairy and mustard." }),
  extra({ id: "idli-sambar", name: "Idli Sambar (4 pcs)", vendor: "Tiffin Tales", area: "Jayanagar", category: "Idli", veg: true, image: "/food/idli-sambar.jpg", price: 49, originalPrice: 110, stock: 8, distanceKm: 2.4, pickup: ["18:00", "20:00"], description: "Four soft steamed idlis with piping hot sambar and green coconut chutney.", contains: ["4 idlis", "Sambar", "Coconut chutney"], allergens: "Contains lentils and mustard." }),
  extra({ id: "tiramisu-cup", name: "Classic Tiramisu Cup", vendor: "Dolce Cafe", area: "Church Street", category: "Tiramisu", veg: true, image: "/food/tiramisu.jpg", price: 99, originalPrice: 220, stock: 5, distanceKm: 2.1, pickup: ["20:00", "22:00"], description: "Layers of coffee-soaked sponge and mascarpone cream, dusted with cocoa.", contains: ["1 tiramisu cup", "Wooden spoon"], allergens: "Contains gluten, dairy, eggs and caffeine." }),
  extra({ id: "veg-puff", name: "Chicken Puff Pair", vendor: "Oven Fresh Bakery", area: "Koramangala", category: "Bakery", veg: false, image: "/food/veg-puff.jpg", price: 49, originalPrice: 110, stock: 8, distanceKm: 1.6, pickup: ["19:00", "21:00"], description: "Two flaky, golden puff pastries with a spiced chicken filling.", contains: ["2 chicken puffs"], allergens: "Contains gluten and dairy." }),
  extra({ id: "butter-croissants", name: "Butter Croissants (6 pcs)", vendor: "Crumb & Croissant", area: "HSR Layout", category: "Pastry", veg: true, image: "/food/croissants.jpg", price: 149, originalPrice: 330, stock: 4, distanceKm: 3.5, pickup: ["20:00", "21:30"], description: "Six buttery, flaky croissants baked this morning.", contains: ["6 croissants"], allergens: "Contains gluten and dairy." }),
  extra({ id: "grilled-sandwich", name: "Grilled Veg Cheese Sandwich", vendor: "Toast Tales", area: "Indiranagar", category: "Sandwich", veg: true, image: "/food/grilled-sandwich.jpg", price: 69, originalPrice: 150, stock: 7, distanceKm: 0.9, pickup: ["18:30", "20:30"], description: "Grilled sandwich with green chutney, fresh veggies and melted cheese, served with ketchup.", contains: ["3 sandwich triangles", "Ketchup"], allergens: "Contains gluten and dairy." }),
  extra({ id: "supreme-pizza", name: "Supreme Pepperoni Pizza (8 slices)", vendor: "Oven Story", area: "Marathahalli", category: "Pizza", veg: false, image: "/food/supreme-pizza.jpg", price: 249, originalPrice: 520, stock: 3, distanceKm: 5.7, pickup: ["21:00", "22:30"], description: "A large pizza loaded with salami, mushrooms, olives and bell peppers.", contains: ["Large pizza, 8 slices"], allergens: "Contains gluten and dairy." }),
  extra({ id: "masala-pav-bhaji", name: "Masala Pav Bhaji with Butter", vendor: "Bombay Bites", area: "Jayanagar", category: "Pav Bhaji", veg: true, image: "/food/masala-pav-bhaji.jpg", price: 79, originalPrice: 160, stock: 6, distanceKm: 2.5, pickup: ["19:30", "21:30"], description: "Rich, buttery pav bhaji with green peas, a cube of butter, chopped onion, lemon and five soft pav.", contains: ["Bhaji", "5 pav", "Onion & lemon"], allergens: "Contains gluten and dairy." }),
  extra({ id: "choc-donuts", name: "Chocolate Sprinkle Donuts (2 pcs)", vendor: "Dough & Co", area: "Indiranagar", category: "Donut", veg: true, image: "/food/donut-sprinkle.jpg", price: 59, originalPrice: 130, stock: 6, distanceKm: 1.1, pickup: ["19:00", "21:00"], description: "Fluffy donuts dipped in chocolate glaze and covered in rainbow sprinkles.", contains: ["2 donuts"], allergens: "Contains gluten, dairy and eggs." }),
  extra({ id: "fudgy-brownies", name: "Fudgy Chocolate Brownies (3 pcs)", vendor: "Brownie Boutique", area: "Jayanagar", category: "Desserts", veg: true, image: "/food/brownie-stack.jpg", price: 89, originalPrice: 190, stock: 5, distanceKm: 2.7, pickup: ["19:30", "21:30"], description: "Three thick, fudgy chocolate brownies topped with melted chocolate chunks.", contains: ["3 brownies", "Chocolate chunks"], allergens: "Contains gluten, dairy and eggs. May contain nuts." }),
  extra({ id: "paneer-roll", name: "Paneer Kathi Roll", vendor: "Roll Mantra", area: "BTM Layout", category: "Rolls", veg: true, image: "/food/paneer-roll.jpg", price: 79, originalPrice: 160, stock: 6, distanceKm: 3.8, pickup: ["20:00", "22:00"], description: "Charred paneer tikka with onions, peppers and mint chutney in a soft roomali roll.", contains: ["2 paneer rolls", "Mint chutney"], allergens: "Contains gluten and dairy." }),
];

const ALL_RAW = [...RAW, ...EXTRAS];

export const LISTINGS: Listing[] = ALL_RAW.map((l, i) => ({
  ...l,
  rating: Math.round((4.1 + ((i * 7) % 9) / 10) * 10) / 10,
  reviews: 180 + ((i * 137) % 1100),
}));

/**
 * An order an NGO has already placed (and is paying for) with a restaurant.
 * Donors can buy extra food from that restaurant, which the kitchen hands to the NGO for free on top of the paid order.
 * Sample data for the demo.
 */
export interface NgoOrder {
  id: string;
  ngo: string;
  area: string;
  mission: string;
  vendor: string; // must match Listing.vendor
  ordered: string; // what the NGO is paying for
  paidMeals: number;
  wantExtra: number; // extra meals the NGO could use on top
  donatedBase: number; // already donated before this session
  pickupStart: string;
  pickupEnd: string;
}

export const NGO_ORDERS: NgoOrder[] = [
  {
    id: "ngo-asha-kiran",
    ngo: "Asha Kiran Children's Home",
    area: "Malleshwaram",
    mission: "Meals for 60 children after school",
    vendor: "Annapurna Meals",
    ordered: "15 × Home-style Veg Thali",
    paidMeals: 15,
    wantExtra: 12,
    donatedBase: 4,
    pickupStart: "21:00",
    pickupEnd: "22:30",
  },
  {
    id: "ngo-seva-sadan",
    ngo: "Seva Sadan Night Shelter",
    area: "Frazer Town",
    mission: "Hot dinners for people sleeping rough",
    vendor: "Dum Pukht Kitchen",
    ordered: "20 × Veg Dum Biryani",
    paidMeals: 20,
    wantExtra: 14,
    donatedBase: 6,
    pickupStart: "21:00",
    pickupEnd: "22:30",
  },
  {
    id: "ngo-hope-street",
    ngo: "Hope Street Youth Club",
    area: "Koramangala",
    mission: "Evening meals for street-connected teens",
    vendor: "Burger House",
    ordered: "10 × Classic French Fries",
    paidMeals: 10,
    wantExtra: 8,
    donatedBase: 1,
    pickupStart: "18:00",
    pickupEnd: "20:00",
  },
  {
    id: "ngo-annapoorna",
    ngo: "Annapoorna Seva Trust",
    area: "Jayanagar",
    mission: "Breakfast and tiffin for elderly residents",
    vendor: "Tiffin Tales",
    ordered: "25 × Idli Sambar",
    paidMeals: 25,
    wantExtra: 15,
    donatedBase: 9,
    pickupStart: "18:00",
    pickupEnd: "20:00",
  },
  {
    id: "ngo-little-hands",
    ngo: "Little Hands Foundation",
    area: "HSR Layout",
    mission: "Snacks for a learning centre",
    vendor: "The Daily Loaf",
    ordered: "10 × Assorted Bakery Surprise Bag",
    paidMeals: 10,
    wantExtra: 8,
    donatedBase: 2,
    pickupStart: "20:00",
    pickupEnd: "21:30",
  },
];

/** Flat delivery partner fee (₹) for delivery orders. Demo value. */
export const DELIVERY_FEE = 29;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** A restaurant: all the surplus items one kitchen has listed. */
export interface Vendor {
  slug: string;
  name: string;
  area: string;
  rating: number;
  reviews: number;
  categories: string[];
  items: Listing[];
  cover: ArtKind;
  maxDiscount: number;
  description: string;
}

function buildVendors(descriptions?: Record<string, string | null>): Vendor[] {
  const groups = new Map<string, Listing[]>();
  for (const l of LISTINGS) groups.set(l.vendor, [...(groups.get(l.vendor) ?? []), l]);
  return [...groups.entries()].map(([name, items]) => {
    const best = [...items].sort((a, b) => b.rating - a.rating)[0];
    const categories = [...new Set(items.map((i) => i.category))];
    const maxDiscount = Math.max(...items.map((i) => Math.round(((i.originalPrice - i.price) / i.originalPrice) * 100)));
    const slug = slugify(name);
    return {
      slug,
      name,
      area: items[0].area,
      rating: Math.round((items.reduce((n, i) => n + i.rating, 0) / items.length) * 10) / 10,
      reviews: items.reduce((n, i) => n + i.reviews, 0),
      categories,
      items,
      cover: best.art,
      maxDiscount,
      description: descriptions?.[slug] || `Fresh ${categories.join(", ").toLowerCase()} from ${items[0].area}, rescued at up to ${maxDiscount}% off.`,
    };
  });
}

export const VENDORS: Vendor[] = buildVendors();

/**
 * Swap the built-in sample catalog for the live one from the database.
 * The arrays are changed in place so every module that imported them sees the new data.
 */
export function replaceCatalog(listings: Listing[], ngoOrders: NgoOrder[], vendorDescriptions: Record<string, string | null>) {
  LISTINGS.splice(0, LISTINGS.length, ...listings);
  NGO_ORDERS.splice(0, NGO_ORDERS.length, ...ngoOrders);
  VENDORS.splice(0, VENDORS.length, ...buildVendors(vendorDescriptions));
}

export const vendorBySlug = (slug: string) => VENDORS.find((v) => v.slug === slug);

/** Rough delivery time window (minutes) for a given distance. */
export const etaRange = (km: number): [number, number] => {
  const lo = 15 + Math.round(km * 2.5);
  return [lo, lo + 10];
};

/** "2k+", "480+" style label. */
export const reviewsLabel = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)}k+` : `${Math.floor(n / 10) * 10}+`);

export const listingsForVendor = (vendor: string) => LISTINGS.filter((l) => l.vendor === vendor);

export const discountPct = (l: Listing) =>
  Math.round(((l.originalPrice - l.price) / l.originalPrice) * 100);

export function fmtTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hr} ${suffix}` : `${hr}:${String(m).padStart(2, "0")} ${suffix}`;
}

export const pickupLabel = (l: Listing) => `${fmtTime(l.pickupStart)} – ${fmtTime(l.pickupEnd)}`;
