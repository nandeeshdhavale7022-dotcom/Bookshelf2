import mongoose from "mongoose";

const PLACEHOLDER_COVER = "https://placehold.co/240x340/f0eee4/65704f?text=Book";

const annotationSchema = new mongoose.Schema({
  text: { type: String, required: true, maxlength: 2000 },
  note: { type: String, trim: true, maxlength: 1000, default: "" },
  page: { type: Number, required: true, min: 1 },
  startOffset: { type: Number, required: true, min: 0 },
  endOffset: { type: Number, required: true, min: 1 },
  createdAt: { type: Date, default: Date.now },
});

const bookSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  externalId: { type: String, required: true, trim: true },
  title: { type: String, required: true, trim: true, maxlength: 500 },
  authors: { type: [String], default: ["Unknown Author"] },
  coverImage: { type: String, default: PLACEHOLDER_COVER },
  description: { type: String, default: "" },
  freeReadUrl: { type: String, trim: true },
  totalPages: { type: Number, default: 0, min: 0 },
  currentPage: { type: Number, default: 0, min: 0 },
  shelf: { type: String, enum: ["want-to-read", "currently-reading", "finished"], required: true, default: "want-to-read" },
  rating: { type: Number, min: 0, max: 5, default: 0 },
  review: { type: String, maxlength: 1000, default: "" },
  annotations: { type: [annotationSchema], default: [] },
  dateAdded: { type: Date, default: Date.now },
  dateFinished: { type: Date },
}, { timestamps: false });

bookSchema.index({ userId: 1, externalId: 1 }, { unique: true });

export default mongoose.model("Book", bookSchema);
