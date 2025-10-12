// models/Solution.js
const { ObjectId } = require('mongodb');

class Solution {
    constructor(userId, image, mimeType = 'image/jpeg') {
        this._id = new ObjectId();
        this.userId = new ObjectId(userId);
        this.image = image;
        this.mimeType = mimeType;
        this.createdAt = new Date();
    }
}

module.exports = Solution;
