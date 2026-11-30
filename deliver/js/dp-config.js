// ============================================================
//  DOBARA DELIVERY PARTNER ONBOARDING - dp-config.js
//  Everything that is configurable lives here: eligibility age,
//  vehicle fields, document requirements, test OTP, reapply rule.
//  Prototype settings only. Nothing here is a verified legal rule.
// ============================================================
const DP = { ui: { errors: {}, devOpen: false }, mem: { files: {}, docErr: {} } };

DP.CONFIG = {
  minAge: 18,              // PROTOTYPE setting, not a verified legal requirement
  testOtp: "123456",       // demo / test OTP only
  resendSeconds: 30,
  maxFileMB: 5,
  allowReapplyDefault: false,   // reapplication only if switched on in the demo controls
  storageKey: "dobara-dp-v1",

  countryCodes: [
    { code: "+91", label: "India (+91)", min: 10, max: 10 },
    { code: "+1", label: "USA / Canada (+1)", min: 10, max: 10 },
    { code: "+44", label: "UK (+44)", min: 10, max: 10 },
    { code: "+971", label: "UAE (+971)", min: 9, max: 9 },
    { code: "+65", label: "Singapore (+65)", min: 8, max: 8 },
    { code: "+880", label: "Bangladesh (+880)", min: 10, max: 10 },
    { code: "+94", label: "Sri Lanka (+94)", min: 9, max: 9 },
  ],

  states: ["Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
    "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Punjab", "Rajasthan", "Tamil Nadu",
    "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Other"],

  steps: [
    { n: 1, label: "Personal", long: "Personal Information" },
    { n: 2, label: "Vehicle", long: "Vehicle Information" },
    { n: 3, label: "Documents", long: "Documents" },
    { n: 4, label: "Payment", long: "Payment Details" },
    { n: 5, label: "Review", long: "Review & Submit" },
  ],

  vehicles: [
    { id: "bicycle", label: "Bicycle", icon: "i-bicycle" },
    { id: "scooter", label: "Scooter", icon: "i-scooter" },
    { id: "motorcycle", label: "Motorcycle", icon: "i-motorcycle" },
    { id: "electric", label: "Electric scooter", icon: "i-electric" },
    { id: "other", label: "Other", icon: "i-other" },
  ],

  // Which vehicle types must give driving licence details (configurable, not a legal claim)
  licenceDetailsFor: ["scooter", "motorcycle"],

  // Vehicle fields per type. req = required.
  vehicleFields: {
    bicycle: [
      { key: "bicycleType", label: "Bicycle type", type: "select", req: true, options: ["Regular", "Geared", "Cargo bicycle", "Other"] },
      { key: "make", label: "Make", req: false }, { key: "model", label: "Model", req: false }, { key: "colour", label: "Colour", req: false },
    ],
    scooter: [
      { key: "reg", label: "Registration number", req: true, kind: "reg", ph: "e.g. KA01AB1234", upper: true },
      { key: "make", label: "Make", req: true }, { key: "model", label: "Model", req: true }, { key: "colour", label: "Colour", req: true },
    ],
    motorcycle: [
      { key: "reg", label: "Registration number", req: true, kind: "reg", ph: "e.g. KA01AB1234", upper: true },
      { key: "make", label: "Make", req: true }, { key: "model", label: "Model", req: true }, { key: "colour", label: "Colour", req: true },
    ],
    electric: [
      { key: "reg", label: "Registration number", req: false, kind: "reg", hint: "Only if your vehicle has one.", ph: "e.g. KA01AB1234", upper: true },
      { key: "make", label: "Make", req: true }, { key: "model", label: "Model", req: true }, { key: "colour", label: "Colour", req: true },
      { key: "range", label: "Battery range in km", req: false, kind: "number", mode: "numeric", hint: "Approximate is fine." },
    ],
    other: [
      { key: "desc", label: "Vehicle description", req: true, type: "textarea", ph: "Tell us what you will deliver on" },
      { key: "reg", label: "Registration information", req: false, kind: "regloose", hint: "Only if applicable.", upper: true },
    ],
  },

  // Configurable document requirements.
  // appliesTo: vehicle ids or "all". requiredFor: vehicle ids where it must be uploaded.
  docs: [
    { id: "identity", name: "Identity proof", desc: "A clear photo or scan of a government ID. All four corners and the text should be easy to read.",
      appliesTo: "all", requiredFor: ["bicycle", "scooter", "motorcycle", "electric", "other"],
      types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], typeHint: "JPG, PNG or PDF" },
    { id: "licence", name: "Driving licence", desc: "Front side of your driving licence, with the photo and number visible.",
      appliesTo: ["scooter", "motorcycle"], requiredFor: ["scooter", "motorcycle"],
      types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], typeHint: "JPG, PNG or PDF" },
    { id: "rc", name: "Vehicle registration document", desc: "Registration certificate of your vehicle, if it has one.",
      appliesTo: ["scooter", "motorcycle", "electric", "other"], requiredFor: ["scooter", "motorcycle"],
      types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], typeHint: "JPG, PNG or PDF" },
    { id: "photo", name: "Profile photo", desc: "A clear photo of your face, no sunglasses or cap.",
      appliesTo: "all", requiredFor: [],
      types: ["image/jpeg", "image/png", "image/webp"], typeHint: "JPG or PNG image only" },
    { id: "other", name: "Other supporting document", desc: "Anything else you would like us to see. Not required.",
      appliesTo: "all", requiredFor: [],
      types: ["image/jpeg", "image/png", "image/webp", "application/pdf"], typeHint: "JPG, PNG or PDF" },
  ],

  appStatus: {
    draft: "Draft", pending: "Pending Review", under_review: "Under Review",
    info_required: "Additional Information Required", approved: "Approved", rejected: "Rejected",
  },
  docStatus: {
    not_uploaded: "Not uploaded", uploading: "Uploading", uploaded: "Uploaded", pending: "Pending review",
    verified: "Verified", rejected: "Rejected", needs_correction: "Needs correction",
  },

  rejectionPresets: [
    "We could not match the name on your identity proof with the name on your application.",
    "The documents provided were not clear enough for us to complete the review.",
    "We are not onboarding delivery partners in your area right now.",
  ],
  correctionPresets: [
    "The photo is blurry. Some details cannot be read.",
    "The document looks cropped. Please show all four corners.",
    "The document has expired. Please upload a current one.",
  ],
};
