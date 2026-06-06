import mongoose from 'mongoose';

const productSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  originalPrice: { type: Number, min: 0 },
  discount: { type: Number, default: 0, min: 0, max: 100 },
  discountType: { type: String, enum: ['percentage', 'fixed'], default: 'percentage' },
  discountEndDate: { type: Date, default: null },
  condition: { type: String, enum: ['new', 'like new', 'good', 'fair', 'needs repair'], default: 'new' },
  usedDuration: String,
  reasonForSelling: String,
  courseName: String,
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  subcategory: { type: String, default: 'other' },
  images: [{ type: String, required: true }],
  imageFileIds: [{ type: String }],
  sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  stock: { type: Number, default: 999, min: 0 },
  negotiable: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  deliveryTime: { type: String, default: '25-35 min' },
  rating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  hasSizes: { type: Boolean, default: false },
  sizes: [{ 
    size: { type: String, enum: ['XS', 'S', 'M', 'L', 'XL', 'XXL'], required: true },
    stock: { type: Number, default: 0, min: 0 },
    price: { type: Number }
  }],
  createdAt: { type: Date, default: Date.now }
});

productSchema.virtual('isDiscounted').get(function() {
  return this.discount > 0 && (!this.discountEndDate || new Date() <= new Date(this.discountEndDate));
});

productSchema.virtual('finalPrice').get(function() {
  if (this.isDiscounted) {
    if (this.discountType === 'percentage') {
      return this.price - (this.price * this.discount / 100);
    } else {
      return this.price - this.discount;
    }
  }
  return this.price;
});

productSchema.set('toJSON', { virtuals: true });
productSchema.set('toObject', { virtuals: true });
productSchema.index({ title: 'text', description: 'text' });

export default mongoose.model('Product', productSchema);