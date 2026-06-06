import Product from '../models/Product.js';
import Category from '../models/Category.js';
import imagekit from '../config/imagekit.js';

const getProducts = async (req, res) => {
  try {
    const { category, subcategory, condition, minPrice, maxPrice, search, negotiable, sort } = req.query;
    let query = { status: 'active' };
    
    if (category) {
      const categoryDoc = await Category.findOne({ slug: category });
      if (categoryDoc) query.category = categoryDoc._id;
    }
    if (subcategory) query.subcategory = subcategory;
    if (condition) query.condition = condition;
    if (negotiable === 'true') query.negotiable = true;
    if (minPrice || maxPrice) {
      query.price = {};
      if (minPrice) query.price.$gte = Number(minPrice);
      if (maxPrice) query.price.$lte = Number(maxPrice);
    }
    if (search) query.$text = { $search: search };
    
    let productsQuery = Product.find(query).populate('category', 'name slug icon').populate('sellerId', 'name email');
    
    if (sort === 'price_asc') productsQuery = productsQuery.sort({ price: 1 });
    else if (sort === 'price_desc') productsQuery = productsQuery.sort({ price: -1 });
    else productsQuery = productsQuery.sort({ createdAt: -1 });
    
    const products = await productsQuery;
    res.json(products);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('category', 'name slug icon')
      .populate('sellerId', 'name email sellerDetails');
    if (product) {
      res.json(product);
    } else {
      res.status(404).json({ message: 'Product not found' });
    }
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const createProduct = async (req, res) => {
  try {
    const { 
      title, description, price, originalPrice, discount, discountType, discountEndDate,
      condition, usedDuration, reasonForSelling, courseName, category, 
      subcategory, negotiable, location, deliveryTime,
      hasSizes, sizes
    } = req.body;
    
    const imageUrls = [];
    const imageFileIds = [];
    
    if (req.files && req.files.length > 0) {
      for (const file of req.files) {
        const uploadedImage = await imagekit.upload({
          file: file.buffer.toString('base64'),
          fileName: `${Date.now()}-${file.originalname}`,
          folder: '/campusmart-products'
        });
        imageUrls.push(uploadedImage.url);
        imageFileIds.push(uploadedImage.fileId);
      }
    }
    
    // Parse sizes if provided
    let parsedSizes = [];
    if (hasSizes === 'true' && sizes) {
      parsedSizes = JSON.parse(sizes);
    }
    
    // Set original price (the price user entered)
    const baseOriginalPrice = parseFloat(price);
    let basePrice = baseOriginalPrice;
    let discountValue = 0;
    
    // Calculate discounted price if discount exists
    if (discount && discount > 0) {
      if (discountType === 'percentage') {
        discountValue = (baseOriginalPrice * discount) / 100;
        basePrice = baseOriginalPrice - discountValue;
      } else {
        discountValue = parseFloat(discount);
        basePrice = baseOriginalPrice - discountValue;
      }
    }
    
    const product = await Product.create({
      title,
      description,
      price: basePrice,
      originalPrice: baseOriginalPrice,
      discount: discount || 0,
      discountType: discountType || 'percentage',
      discountEndDate: discountEndDate || null,
      condition,
      usedDuration,
      reasonForSelling,
      courseName,
      category,
      subcategory,
      negotiable: negotiable === 'true',
      images: imageUrls,
      imageFileIds,
      sellerId: req.user._id,
      stock: 999,
      location: location || 'Gulshan',
      deliveryTime: deliveryTime || '25-35 min',
      hasSizes: hasSizes === 'true',
      sizes: parsedSizes
    });
    
    res.status(201).json(product);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const updateProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.sellerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    
    const { 
      title, description, price, originalPrice, discount, discountType, discountEndDate,
      condition, usedDuration, reasonForSelling, courseName, category, 
      subcategory, negotiable, status, location, deliveryTime,
      hasSizes, sizes
    } = req.body;
    
    // Get the base original price
    const baseOriginalPrice = originalPrice || price || product.originalPrice;
    let basePrice = baseOriginalPrice;
    let discountValue = 0;
    
    // Calculate discounted price if discount exists
    if (discount && discount > 0) {
      if (discountType === 'percentage') {
        discountValue = (baseOriginalPrice * discount) / 100;
        basePrice = baseOriginalPrice - discountValue;
      } else {
        discountValue = parseFloat(discount);
        basePrice = baseOriginalPrice - discountValue;
      }
    } else {
      basePrice = baseOriginalPrice;
    }
    
    product.title = title || product.title;
    product.description = description || product.description;
    product.price = basePrice;
    product.originalPrice = baseOriginalPrice;
    product.discount = discount !== undefined ? discount : 0;
    product.discountType = discountType || 'percentage';
    product.discountEndDate = discountEndDate || null;
    product.condition = condition || product.condition;
    product.usedDuration = usedDuration || product.usedDuration;
    product.reasonForSelling = reasonForSelling || product.reasonForSelling;
    product.courseName = courseName || product.courseName;
    product.category = category || product.category;
    product.subcategory = subcategory || product.subcategory;
    product.negotiable = negotiable === 'true';
    product.status = status || product.status;
    product.location = location || product.location;
    product.deliveryTime = deliveryTime || product.deliveryTime;
    product.hasSizes = hasSizes === 'true';
    
    if (hasSizes === 'true' && sizes) {
      product.sizes = JSON.parse(sizes);
    }
    
    if (req.files && req.files.length > 0) {
      for (const fileId of product.imageFileIds) {
        try { await imagekit.deleteFile(fileId); } catch (err) { console.error(err); }
      }
      const imageUrls = [], imageFileIds = [];
      for (const file of req.files) {
        const uploadedImage = await imagekit.upload({
          file: file.buffer.toString('base64'),
          fileName: `${Date.now()}-${file.originalname}`,
          folder: '/campusmart-products'
        });
        imageUrls.push(uploadedImage.url);
        imageFileIds.push(uploadedImage.fileId);
      }
      product.images = imageUrls;
      product.imageFileIds = imageFileIds;
    }
    
    const updatedProduct = await product.save();
    res.json(updatedProduct);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });
    if (product.sellerId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    for (const fileId of product.imageFileIds) {
      try { await imagekit.deleteFile(fileId); } catch (err) { console.error(err); }
    }
    await product.deleteOne();
    res.json({ message: 'Product removed successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const getProductsBySeller = async (req, res) => {
  try {
    const products = await Product.find({ sellerId: req.params.sellerId, status: 'active' }).populate('category', 'name');
    res.json(products);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

export { 
  getProducts, 
  getProductById, 
  createProduct, 
  updateProduct, 
  deleteProduct, 
  getProductsBySeller
};