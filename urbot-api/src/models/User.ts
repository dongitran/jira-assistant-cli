import mongoose, { Schema, Document } from 'mongoose';
import { UserSettings } from '../types';

export interface IUser extends Document {
  urbotKey: string;
  username?: string;
  email?: string;
  settings: UserSettings;
  createdAt: Date;
  updatedAt: Date;
  lastActiveAt: Date;
  isActive: boolean;
  jiraEnabled: boolean;
  updateLastActive(): Promise<IUser>;
}

const UserSchema: Schema = new Schema({
  urbotKey: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  username: {
    type: String,
    trim: true,
    maxlength: 50,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
  },
  settings: {
    model: {
      type: String,
      enum: ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-1.0-pro'],
      default: 'gemini-2.5-flash',
    },
    temperature: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.7,
    },
    maxTokens: {
      type: Number,
      min: 100,
      max: 4000,
      default: 2000,
    },
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  jiraEnabled: {
    type: Boolean,
    default: false,
  },
  lastActiveAt: {
    type: Date,
    default: Date.now,
  },
}, {
  timestamps: true,
});

UserSchema.index({ urbotKey: 1, isActive: 1 });
UserSchema.index({ lastActiveAt: 1 });

UserSchema.methods.updateLastActive = function() {
  this.lastActiveAt = new Date();
  return this.save();
};

export default mongoose.model<IUser>('User', UserSchema);