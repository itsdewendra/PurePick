import { GoogleGenerativeAI } from "@google/generative-ai";
import { MAX_MESSAGES } from '@/data/constants';
import connectDB from '@/lib/db-connect';
import ProductInsight from '@/models/product-insight';
import { NextRequest, NextResponse } from "next/server";

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY!);


export async function GET(req: Request) {
    try {
        const productId = req.headers.get('productId');
        const userId = req.headers.get('userId');

        if (!productId || !userId) {
            return NextResponse.json({ error: 'Product ID and User ID are required' }, { status: 400 });
        }

        await connectDB();
        const product = await ProductInsight.findById(productId);

        if (product.chat.messageCount > MAX_MESSAGES || product.userIdCopy._id.toString() !== userId) {
            return NextResponse.json({ error: 'Chat limit reached' }, { status: 400 });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: 'Error checking chat limit' }, { status: 500 });
    }
}


export async function POST(req: NextRequest) { // send message
    try {
        const { productId, userMessage, aiMessage: providedAiMessage, productInsights, userDetails } = await req.json();

        if (!userMessage?.content) {
            return NextResponse.json({ error: "Message content is required" }, { status: 400 });
        }
        
        if(userMessage.content.length > 2000) {
            return NextResponse.json({ error: "Message too long" }, { status: 400 });
        }

        await connectDB();
        
        const product = await ProductInsight.findById(productId);
        if (!product) {
            return NextResponse.json({ error: "Product not found" }, { status: 404 });
        }

        if (product.chat.messageCount > MAX_MESSAGES) {
            return NextResponse.json({ error: "Message limit reached" }, { status: 400 });
        }

        let aiMessageContent = providedAiMessage?.content?.trim();
        let aiMessageId = providedAiMessage?.id || crypto.randomUUID();

        if (!aiMessageContent) {
            if (!process.env.GOOGLE_GEMINI_API_KEY) {
                return NextResponse.json({ error: "Server Gemini API key is not configured" }, { status: 500 });
            }

            const systemInstruction = `You are PurePick AI, an advanced product analysis and health advisory system. Your expertise covers product analysis, nutritional science, ingredient safety, and personalized health recommendations.

            Response Guidelines:
            - Deliver factual, scientifically-backed information
            - Cite reliable medical and research sources
            - Maintain clear, professional communication
            - Focus on product and health-related queries
            - Structure responses for easy understanding
            - Keep responses under 500 words
            - Use bullet points for key information
            - Include relevant health warnings
            - Highlight important safety considerations

            User Context:
            ${JSON.stringify(userDetails || {})}
            
            Current Product Context:
            ${JSON.stringify(productInsights || product)}`;

            const model = genAI.getGenerativeModel({
                model: "gemini-1.5-flash",
                generationConfig: {
                    temperature: 0.3,
                    topK: 3,
                    topP: 0.95,
                    maxOutputTokens: 2048,
                },
                systemInstruction
            });

            const chat = model.startChat({
                history: (product.chat?.messages || []).map((m: { role: string; content: string }) => ({
                    role: m.role === 'user' ? 'user' : 'model',
                    parts: [{ text: m.content }]
                }))
            });

            const result = await chat.sendMessage(`User's Question:\n${userMessage.content.trim()}`);
            aiMessageContent = result.response.text().trim();
        }

        const aiTimestamp = new Date();
        const messages = [
            {
                id: userMessage.id,
                role: 'user',
                content: userMessage.content.trim(),
                timestamp: new Date()
            },
            {
                id: aiMessageId,
                role: 'assistant',
                content: aiMessageContent,
                timestamp: aiTimestamp
            }
        ];

        await ProductInsight.findByIdAndUpdate(
            productId,
            {
                $push: { 
                    'chat.messages': { 
                        $each: messages 
                    } 
                },
                $inc: { 'chat.messageCount': 1 }
            },
            { new: true, runValidators: true }
        );

        return NextResponse.json({
            success: true,
            aiMessage: {
                id: aiMessageId,
                role: 'assistant',
                content: aiMessageContent,
                timestamp: aiTimestamp,
                isComplete: true
            }
        });
    } catch (error) {
        return NextResponse.json({ 
            error: "Failed to save messages",
            details: error instanceof Error ? error.message : "Unknown error"
        }, { status: 500 });
    }
}