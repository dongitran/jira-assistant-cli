import mongoose, { Schema, Document } from 'mongoose';
import { ChatMessage } from '../types';

export interface IConversation extends Document {
  userId: mongoose.Types.ObjectId;
  sessionId: string;
  messages: ChatMessage[];
  modelName: string;
  temperature: number;
  createdAt: Date;
  updatedAt: Date;
  isActive: boolean;
  addMessage(message: ChatMessage): Promise<IConversation>;
  clearMessages(): Promise<IConversation>;
}

const MessageSchema: Schema = new Schema({
  role: {
    type: String,
    enum: ['user', 'assistant'],
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

const ConversationSchema: Schema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  sessionId: {
    type: String,
    required: true,
    index: true,
  },
  messages: [MessageSchema],
  modelName: {
    type: String,
    enum: ['gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash', 'gemini-1.0-pro'],
    required: true,
  },
  temperature: {
    type: Number,
    min: 0,
    max: 1,
    required: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
}, {
  timestamps: true,
});

ConversationSchema.index({ userId: 1, sessionId: 1 });
ConversationSchema.index({ userId: 1, isActive: 1, updatedAt: -1 });

ConversationSchema.methods.addMessage = function(message: ChatMessage) {
  this.messages.push(message);
  return this.save();
};

ConversationSchema.methods.clearMessages = function() {
  this.messages = [];
  return this.save();
};

export default mongoose.model<IConversation>('Conversation', ConversationSchema);