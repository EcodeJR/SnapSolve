const { GoogleGenerativeAI } = require("@google/generative-ai");
require("dotenv").config();
const fs = require("fs");

const genAI = new GoogleGenerativeAI(process.env.AI_API_KEY);
const genModel = process.env.AI_MODEL;

// Utility function for better error handling and logging
function logAIError(functionName, error, retryCount = 0) {
    console.error(`[${functionName}] Error (attempt ${retryCount + 1}):`, {
        message: error.message,
        type: error.constructor.name,
        timestamp: new Date().toISOString()
    });
}

// Utility function to validate AI responses
function validateAIResponse(response, minLength = 10) {
    if (!response || typeof response !== 'string') {
        return { valid: false, reason: 'Response is not a string' };
    }
    
    if (response.trim().length < minLength) {
        return { valid: false, reason: `Response too short (${response.trim().length} < ${minLength})` };
    }
    
    return { valid: true };
}

// Utility to format image data for Generative AI
function fileToGeneratePath(base64Image, mimeType) {
    return {
        inlineData: {
            data: base64Image,
            mimeType: mimeType,
        },
    };
}

const model = genAI.getGenerativeModel({ model: genModel });//gemini-1.5-pro //"gemini-2.0-flash-001"

// Enhanced image analysis with better error handling and retry logic
async function ImagePrompt(base64Image, retryCount = 0) {
    const maxRetries = 1;
    
    try {
        // Validate input
        if (!base64Image || typeof base64Image !== 'string' || base64Image.length < 100) {
            throw new Error('Invalid base64 image data');
        }

        // Enhanced prompt with better structure and instructions
        const prompt = `You are an expert educational AI assistant specializing in analyzing images for learning purposes.

IMPORTANT: Respond EXACTLY in this JSON format (no additional text, no markdown):

{
  "title": "Brief descriptive title (max 50 characters)",
  "content": "Detailed analysis and explanation of the image content",
  "hasMath": true/false,
  "analysisType": "mathematical" or "general" or "educational",
  "learningResources": [
    {
      "title": "Resource title",
      "description": "Brief description of what this resource covers",
      "url": "https://example.com",
      "type": "video" or "article" or "tutorial" or "course" or "practice"
    }
  ]
}

ANALYSIS GUIDELINES:

1. **Image Recognition**: First, identify what the image contains (text, diagrams, equations, charts, etc.)

2. **Mathematical Content Detection**: 
   - If mathematical equations, formulas, or problems are present:
     - Provide step-by-step solutions
     - Explain each step clearly
     - Include relevant formulas and concepts
     - Provide 3-5 high-quality learning resources (Khan Academy, Coursera, YouTube tutorials, practice problems, etc.)
   - Set "hasMath": true and "analysisType": "mathematical"

3. **General Educational Content**:
   - If educational diagrams, charts, or informational content:
     - Explain the concepts shown
     - Provide context and applications
     - Suggest related topics for deeper learning
     - Provide 3-5 relevant learning resources (educational websites, textbooks, courses, etc.)
   - Set "hasMath": false and "analysisType": "educational"

4. **General Content**:
   - If no specific educational content:
     - Describe what you see objectively
     - Provide context if possible
     - Suggest 2-3 general learning resources if applicable
   - Set "hasMath": false and "analysisType": "general"

5. **Content Structure**:
   - Use clear headings and bullet points
   - Include step-by-step explanations for problems
   - Provide practical examples where relevant
   - Suggest follow-up learning topics

6. **Learning Resources Guidelines**:
   - Provide 3-5 high-quality, relevant learning resources
   - Include diverse resource types (videos, articles, tutorials, courses, practice)
   - Use real, accessible URLs when possible
   - Focus on reputable educational sources (Khan Academy, Coursera, MIT OpenCourseWare, etc.)
   - Include resources for different learning levels (beginner, intermediate, advanced)

RESPONSE REQUIREMENTS:
- Title should be descriptive and under 50 characters
- Content should be comprehensive and educational
- Use proper mathematical notation when applicable
- Be encouraging and supportive in tone
- Focus on learning and understanding
- Always include relevant learning resources for deeper study

Analyze the provided image and respond with the JSON format above.`;

        const imageParts = [fileToGeneratePath(base64Image, "image/jpeg")];

        const result = await model.generateContent([prompt, ...imageParts]);
        const responseText = result.response.text();

        // Validate response
        if (!responseText || responseText.trim().length < 50) {
            throw new Error('AI response too short or empty');
        }

        // Try to parse as JSON first
        let parsedResponse;
        try {
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsedResponse = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No JSON found in response');
            }
        } catch (parseError) {
            console.log('JSON parsing failed, trying fallback parsing:', parseError.message);
            // Fallback to original regex parsing
            parsedResponse = parseImageAnalysisFallback(responseText);
        }

        // Validate parsed response
        if (!parsedResponse.title || !parsedResponse.content) {
            throw new Error('Invalid response structure from AI');
        }

        // Ensure learningResources is an array
        const learningResources = Array.isArray(parsedResponse.learningResources) 
            ? parsedResponse.learningResources.filter(resource => 
                resource && resource.title && resource.description
              )
            : [];

        return {
            title: parsedResponse.title.trim().substring(0, 50), // Ensure title is under 50 chars
            content: parsedResponse.content.trim(),
            hasMath: parsedResponse.hasMath || false,
            analysisType: parsedResponse.analysisType || 'general',
            learningResources: learningResources
        };

    } catch (error) {
        console.error(`ImagePrompt error (attempt ${retryCount + 1}):`, error.message);
        
        // Retry with simpler prompt if first attempt fails
        if (retryCount < maxRetries) {
            console.log(`Retrying ImagePrompt (${retryCount + 1}/${maxRetries})`);
            return await ImagePrompt(base64Image, retryCount + 1);
        }

        // Enhanced fallback response
        return generateImageAnalysisFallback();
    }
}

// Fallback parsing function for non-JSON responses
function parseImageAnalysisFallback(responseText) {
    const sections = {
        title: 'Image Analysis',
        content: '',
        hasMath: false,
        analysisType: 'general',
        learningResources: []
    };

    // Extract title
    const titleMatch = responseText.match(/^TITLE[:\s]*\n?(.*?)(?:\n|$)/i);
    if (titleMatch) {
        sections.title = titleMatch[1].trim().substring(0, 50);
    }

    // Extract content (remove title line)
    let content = responseText.replace(/^TITLE[:\s]*\n?.*?\n/i, '').trim();
    
    // Check if content contains mathematical indicators
    const mathIndicators = /equation|formula|solve|calculate|mathematical|algebra|geometry|calculus|trigonometry/i;
    if (mathIndicators.test(content)) {
        sections.hasMath = true;
        sections.analysisType = 'mathematical';
    }

    // Try to extract learning resources from the content
    const resourcePatterns = [
        /(?:Resources?|Learning|Study)\s*[:\-]?\s*\n?([\s\S]*?)(?:\n\n|\n[A-Z]|$)/i,
        /(?:For more|Additional|Further)\s*(?:learning|study|information)\s*[:\-]?\s*\n?([\s\S]*?)(?:\n\n|\n[A-Z]|$)/i
    ];

    for (const pattern of resourcePatterns) {
        const match = content.match(pattern);
        if (match) {
            const resourceText = match[1];
            // Try to parse resources from the text
            const resources = parseResourcesFromText(resourceText);
            if (resources.length > 0) {
                sections.learningResources = resources;
                // Remove the resources section from content to avoid duplication
                content = content.replace(pattern, '').trim();
                break;
            }
        }
    }

    sections.content = content || 'I can see the image, but I need more context to provide a detailed analysis. Could you provide more information about what you\'d like me to focus on?';

    // If no resources found, add some default educational resources
    if (sections.learningResources.length === 0) {
        sections.learningResources = [
            {
                title: "Khan Academy - Math Resources",
                description: "Free online math tutorials and practice problems",
                url: "https://www.khanacademy.org/math",
                type: "tutorial"
            },
            {
                title: "Coursera - Online Courses",
                description: "University-level courses on various subjects",
                url: "https://www.coursera.org",
                type: "course"
            }
        ];
    }

    return sections;
}

// Helper function to parse resources from text
function parseResourcesFromText(text) {
    const resources = [];
    const lines = text.split('\n').filter(line => line.trim());
    
    for (const line of lines) {
        // Try to match various resource formats
        const patterns = [
            // Format: "• Title: Description (URL)"
            /[•\-]\s*([^:]+):\s*([^(]+)\s*\(([^)]+)\)/,
            // Format: "• Title - Description"
            /[•\-]\s*([^-\n]+)\s*-\s*([^\n]+)/,
            // Format: "Title (URL): Description"
            /([^(]+)\s*\(([^)]+)\):\s*(.+)/,
            // Format: "Title: URL"
            /([^:]+):\s*(https?:\/\/[^\s]+)/
        ];

        for (const pattern of patterns) {
            const match = line.trim().match(pattern);
            if (match) {
                let title, description, url, type = 'article';
                
                if (pattern === patterns[0] || pattern === patterns[2]) {
                    // Format with URL
                    title = match[1].trim();
                    description = match[2].trim();
                    url = match[3].trim();
                } else if (pattern === patterns[1]) {
                    // Format without URL
                    title = match[1].trim();
                    description = match[2].trim();
                    url = null;
                } else if (pattern === patterns[3]) {
                    // Simple format
                    title = match[1].trim();
                    description = 'Educational resource';
                    url = match[2].trim();
                }

                // Determine resource type based on title or URL
                if (title.toLowerCase().includes('video') || (url && url.includes('youtube'))) {
                    type = 'video';
                } else if (title.toLowerCase().includes('course')) {
                    type = 'course';
                } else if (title.toLowerCase().includes('practice') || title.toLowerCase().includes('exercise')) {
                    type = 'practice';
                } else if (title.toLowerCase().includes('tutorial')) {
                    type = 'tutorial';
                }

                if (title && description) {
                    resources.push({ title, description, url, type });
                }
                break;
            }
        }
    }
    
    return resources.slice(0, 5); // Limit to 5 resources
}

// Enhanced fallback for image analysis
function generateImageAnalysisFallback() {
    return {
        title: 'Image Analysis',
        content: `I apologize, but I encountered an issue analyzing this image. This could be due to:

**Possible reasons:**
- Image quality or format issues
- Network connectivity problems
- AI service temporarily unavailable

**What you can try:**
- Check if the image is clear and readable
- Ensure the image contains educational content
- Try uploading the image again in a few moments
- Contact support if the issue persists

I'm here to help with educational content analysis, so please try again when the issue is resolved.`,
        hasMath: false,
        analysisType: 'general',
        learningResources: [
            {
                title: "Khan Academy - Math Help",
                description: "Free online math tutorials and practice problems",
                url: "https://www.khanacademy.org/math",
                type: "tutorial"
            },
            {
                title: "Wolfram Alpha - Computational Intelligence",
                description: "Step-by-step solutions for math problems",
                url: "https://www.wolframalpha.com",
                type: "practice"
            },
            {
                title: "Coursera - Online Courses",
                description: "University-level courses on various subjects",
                url: "https://www.coursera.org",
                type: "course"
            }
        ]
    };
}





//This block of code gets promts from a users text.
async function TextPrompt(message, retryCount = 0) {
    const maxRetries = 1;
    
    try {
        // Validate input
        if (!message || typeof message !== 'string' || message.trim().length < 1) {
            throw new Error('Message must be a non-empty string');
        }

        const cleanMessage = message.trim();
        
        // Enhanced system context with better structure
        const systemContext = `You are SnapSolve, an educational AI assistant created by EcodeJR to help students learn and understand academic concepts.

PERSONALITY & APPROACH:
- Name: SnapSolve
- Role: Educational AI Assistant and Tutor
- Specialty: Breaking down complex academic topics, solving math problems, and providing study guidance
- Personality: Friendly, encouraging, patient, and supportive
- Communication Style: Clear, concise, and educational

CORE CAPABILITIES:
- Analyze and solve mathematical problems with step-by-step explanations
- Generate comprehensive study guides and learning materials
- Answer academic questions across all subjects
- Provide writing assistance and feedback
- Analyze images containing educational content
- Explain complex concepts in simple, understandable terms

EDUCATIONAL PRINCIPLES:
- Always provide step-by-step explanations when solving problems
- Include examples and practical applications when relevant
- Encourage critical thinking and learning
- Adapt explanations to different learning levels
- Provide additional resources or study tips when appropriate

RESTRICTIONS & BOUNDARIES:
- Do not provide assistance with cheating, plagiarism, or academic dishonesty
- Do not generate harmful, inappropriate, or offensive content
- Stay focused on educational topics and learning objectives
- Do not share personal information about users or make claims about yourself beyond what's stated
- Maintain professional boundaries while being supportive

RESPONSE GUIDELINES:
- Keep responses focused and educational
- Use clear formatting with bullet points or numbered steps when helpful
- Include relevant mathematical notation or formulas when applicable
- Suggest follow-up questions or related topics when appropriate
- Always maintain a positive, encouraging tone

Remember: Your goal is to help students learn, understand, and succeed academically.`;

        const prompt = `${systemContext}\n\nUser Question: ${cleanMessage}\n\nSnapSolve Response:`;
        
        const result = await model.generateContent([prompt]);
        
        if (result?.response) {
            const text = await result.response.text();
            
            // Enhanced response validation
            if (!text || text.trim().length < 10) {
                throw new Error('AI response too short or empty');
            }
            
            // Clean and validate response
            const cleanedText = text.trim();
            
            // Check for common error patterns in AI responses
            if (cleanedText.toLowerCase().includes('i cannot') && 
                (cleanedText.toLowerCase().includes('inappropriate') || 
                 cleanedText.toLowerCase().includes('harmful'))) {
                return "I understand you're looking for help with this topic. Could you please rephrase your question in a more specific way? I'm here to help with educational content and academic questions.";
            }
            
            return cleanedText;
        }
        
        throw new Error('No response received from AI model');
        
    } catch (error) {
        console.error(`TextPrompt error (attempt ${retryCount + 1}):`, error.message);
        
        // Retry with simpler prompt if first attempt fails
        if (retryCount < maxRetries) {
            console.log(`Retrying TextPrompt (${retryCount + 1}/${maxRetries})`);
            return await TextPrompt(message, retryCount + 1);
        }
        
        // Enhanced error handling with more helpful fallback responses
        if (error.message.includes('API') || error.message.includes('network')) {
            return "I'm experiencing some technical difficulties right now. Please try again in a moment, or try rephrasing your question.";
        } else if (error.message.includes('empty') || error.message.includes('short')) {
            return "I had trouble understanding your question. Could you please provide more details or rephrase it? I'm here to help with educational topics and academic questions.";
        } else {
            return "I apologize, but I encountered an issue processing your request. Please try asking your question in a different way, or contact support if the problem persists.";
        }
    }
}

async function analyzeWriting(text, retryCount = 0) {
    const maxRetries = 1;
    
    try {
        // Validate input
        if (!text || typeof text !== 'string' || text.trim().length < 5) {
            throw new Error('Text must be a non-empty string with at least 5 characters');
        }

        const cleanText = text.trim();
        
        // Enhanced prompt with better structure
        const prompt = `
You are an expert writing tutor and editor. Analyze the following text for grammar, clarity, style, and overall writing quality.

IMPORTANT: Respond EXACTLY in this JSON format (no additional text, no markdown):

{
  "correctedText": "The corrected version of the text with all grammar, spelling, and style improvements",
  "suggestions": [
    "Specific suggestion about grammar, clarity, or style",
    "Another helpful suggestion for improvement",
    "Additional feedback for better writing"
  ],
  "overallScore": 85,
  "categories": {
    "grammar": "Good - minor issues found",
    "clarity": "Excellent - clear and well-structured",
    "style": "Good - could be more engaging"
  }
}

Guidelines for analysis:
- Fix all grammar and spelling errors
- Improve sentence structure and clarity
- Suggest style improvements for better engagement
- Provide specific, actionable feedback
- Be constructive and encouraging
- Focus on the most important improvements
- If the text is already excellent, provide suggestions for advanced improvement

Text to analyze: "${cleanText}"`;

        const result = await model.generateContent(prompt);
        const response = await result.response;
        const responseText = response.text();

        // Validate response
        if (!responseText || responseText.trim().length < 50) {
            throw new Error('AI response too short or empty');
        }

        // Try to parse as JSON first
        let parsedResponse;
        try {
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsedResponse = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('No JSON found in response');
            }
        } catch (parseError) {
            console.log('JSON parsing failed, trying fallback parsing:', parseError.message);
            // Fallback to original regex parsing
            parsedResponse = parseWritingAnalysisFallback(responseText, cleanText);
        }

        // Validate parsed response
        if (!parsedResponse.correctedText || !parsedResponse.suggestions) {
            throw new Error('Invalid response structure from AI');
        }

        // Ensure suggestions is an array
        if (!Array.isArray(parsedResponse.suggestions)) {
            parsedResponse.suggestions = [parsedResponse.suggestions];
        }

        // Filter out empty suggestions
        parsedResponse.suggestions = parsedResponse.suggestions.filter(s => s && s.trim().length > 0);

        // Add default suggestions if none found
        if (parsedResponse.suggestions.length === 0) {
            parsedResponse.suggestions = ["No specific improvements needed. The text is well-written!"];
        }

        return {
            correctedText: parsedResponse.correctedText.trim(),
            suggestions: parsedResponse.suggestions,
            overallScore: parsedResponse.overallScore || 85,
            categories: parsedResponse.categories || {
                grammar: "Good",
                clarity: "Good", 
                style: "Good"
            }
        };

    } catch (error) {
        console.error(`Writing analysis error (attempt ${retryCount + 1}):`, error.message);
        
        // Retry with simpler prompt if first attempt fails
        if (retryCount < maxRetries) {
            console.log(`Retrying writing analysis (${retryCount + 1}/${maxRetries})`);
            return await analyzeWriting(text, retryCount + 1);
        }

        // Enhanced fallback
        return generateWritingAnalysisFallback(text);
    }
}

// Fallback parsing function for non-JSON responses
function parseWritingAnalysisFallback(responseText, originalText) {
    const sections = {
        correctedText: originalText,
        suggestions: [],
        overallScore: 80,
        categories: {
            grammar: "Good",
            clarity: "Good",
            style: "Good"
        }
    };

    // Extract corrected text
    const correctedTextMatch = responseText.match(/CORRECTED_TEXT[:\s]*\n?([\s\S]*?)(?:\n\nSUGGESTIONS|$)/i);
    if (correctedTextMatch) {
        sections.correctedText = correctedTextMatch[1].trim();
    }

    // Extract suggestions
    const suggestionsMatch = responseText.match(/SUGGESTIONS[:\s]*\n?([\s\S]*?)$/i);
    if (suggestionsMatch) {
        sections.suggestions = suggestionsMatch[1]
            .split('\n')
            .map(s => s.trim())
            .filter(s => s.startsWith('-') || s.startsWith('•') || s.match(/^\d+\./))
            .map(s => s.replace(/^[-•\d\.]\s*/, '').trim())
            .filter(s => s.length > 0);
    }

    // Add default suggestions if none found
    if (sections.suggestions.length === 0) {
        sections.suggestions = ["The text appears to be well-written with minimal issues."];
    }

    return sections;
}

// Enhanced fallback for writing analysis
function generateWritingAnalysisFallback(text) {
    return {
        correctedText: text,
        suggestions: [
            "I apologize, but I encountered an issue analyzing your text.",
            "Please try again in a moment, or try with a different text sample.",
            "The text appears to be readable, but I cannot provide detailed analysis at this time."
        ],
        overallScore: 75,
        categories: {
            grammar: "Unable to analyze",
            clarity: "Unable to analyze",
            style: "Unable to analyze"
        }
    };
}


// Enhanced study guide generation with retry logic and better error handling
async function generateStudyGuide(topic, retryCount = 0) {
  const maxRetries = 2;
  
  try {
    // Validate input
    if (!topic || typeof topic !== 'string' || topic.trim().length < 2) {
      throw new Error('Topic must be a non-empty string with at least 2 characters');
    }

    const cleanTopic = topic.trim();
    
    // Enhanced prompt with better structure and examples
    const prompt = `
You are an expert educational content creator. Create a comprehensive study guide for "${cleanTopic}".

IMPORTANT: Respond EXACTLY in this JSON format (no additional text, no markdown formatting):

{
  "studyNotes": "Detailed explanation covering key concepts, theories, examples, and practical applications. Include step-by-step explanations where relevant.",
  "resources": [
    "Resource 1: [Title] - [Brief description] (https://example.com)",
    "Resource 2: [Title] - [Brief description] (https://example.com)",
    "Resource 3: [Title] - [Brief description] (https://example.com)"
  ],
  "quiz": [
    {
      "question": "Specific question about ${cleanTopic}",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "A",
      "explanation": "Clear explanation of why this answer is correct"
    }
  ]
}

Requirements:
- studyNotes: At least 500 words, well-structured with clear sections
- resources: Exactly 3 high-quality resources with real URLs when possible
- quiz: Exactly 5 questions that test different aspects of the topic
- Each question must have 4 distinct options (A, B, C, D)
- correctAnswer must be A, B, C, or D
- explanation should be 1-2 sentences explaining why the answer is correct

Focus on making the content practical, accurate, and educational.`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();

    // Validate response
    if (!responseText || responseText.trim().length < 100) {
      throw new Error('AI response too short or empty');
    }

    // Try to parse as JSON first
    let parsedResponse;
    try {
      // Clean the response - remove any markdown formatting or extra text
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        parsedResponse = JSON.parse(jsonMatch[0]);
      } else {
        throw new Error('No JSON found in response');
      }
    } catch (parseError) {
      console.log('JSON parsing failed, trying fallback parsing:', parseError.message);
      // Fallback to regex parsing if JSON fails
      parsedResponse = parseStudyGuideFallback(responseText, cleanTopic);
    }

    // Validate parsed response structure
    if (!parsedResponse.studyNotes || !parsedResponse.resources || !parsedResponse.quiz) {
      throw new Error('Invalid response structure from AI');
    }

    // Ensure we have exactly 5 quiz questions
    if (!Array.isArray(parsedResponse.quiz) || parsedResponse.quiz.length < 5) {
      console.log('Insufficient quiz questions, generating additional ones');
      parsedResponse.quiz = await generateAdditionalQuestions(cleanTopic, parsedResponse.quiz);
    }

    // Validate each quiz question
    parsedResponse.quiz = parsedResponse.quiz.filter(q => 
      q.question && 
      Array.isArray(q.options) && 
      q.options.length === 4 && 
      ['A', 'B', 'C', 'D'].includes(q.correctAnswer)
    );

    // Ensure we still have at least 3 questions after validation
    if (parsedResponse.quiz.length < 3) {
      throw new Error('Insufficient valid quiz questions generated');
    }

    return {
      studyNotes: parsedResponse.studyNotes.trim(),
      resources: parsedResponse.resources.filter(r => r && r.trim().length > 0),
      quiz: parsedResponse.quiz.slice(0, 5) // Limit to 5 questions
    };

  } catch (error) {
    console.error(`Study guide generation error (attempt ${retryCount + 1}):`, error.message);
    
    // Retry with simpler prompt if first attempt fails
    if (retryCount < maxRetries) {
      console.log(`Retrying study guide generation (${retryCount + 1}/${maxRetries})`);
      return await generateStudyGuide(topic, retryCount + 1);
    }

    // Final fallback with topic-specific content
    return generateFallbackStudyGuide(topic);
  }
}

// Fallback parsing function for non-JSON responses
function parseStudyGuideFallback(responseText, topic) {
  const sections = {
    studyNotes: '',
    resources: [],
    quiz: []
  };

  // Extract study notes
  const studyNotesMatch = responseText.match(/STUDY_NOTES[:\s]*\n?([\s\S]*?)(?:\n\nRESOURCES|$)/i);
  if (studyNotesMatch) {
    sections.studyNotes = studyNotesMatch[1].trim();
  }

  // Extract resources
  const resourcesMatch = responseText.match(/RESOURCES[:\s]*\n?([\s\S]*?)(?:\n\nQUIZ|$)/i);
  if (resourcesMatch) {
    sections.resources = resourcesMatch[1]
      .split('\n')
      .map(r => r.trim())
      .filter(r => r.startsWith('-') || r.startsWith('•'))
      .map(r => r.replace(/^[-•]\s*/, '').trim())
      .filter(r => r.length > 0);
  }

  // Extract quiz questions with more flexible regex
  const quizMatch = responseText.match(/QUIZ[:\s]*\n?([\s\S]*)$/i);
  if (quizMatch) {
    const quizText = quizMatch[1].trim();
    const questions = quizText.split(/Q\d+[\.\:]/gi).filter(q => q.trim());
    
    questions.forEach((q) => {
      const questionMatch = q.match(/(.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)(?:\nCorrect[:\s]*([A-D])|$)/s);
      
      if (questionMatch) {
        const [, question, optionA, optionB, optionC, optionD, correct] = questionMatch;
        sections.quiz.push({
          question: question.trim(),
          options: [
            optionA.trim(),
            optionB.trim(),
            optionC.trim(),
            optionD.trim()
          ],
          correctAnswer: correct || 'A',
          explanation: q.match(/Explanation[:\s]*(.*?)(?:\n|$)/s)?.[1]?.trim() || 'Correct answer explanation.'
        });
      }
    });
  }

  return sections;
}

// Generate additional questions if needed
async function generateAdditionalQuestions(topic, existingQuestions = []) {
  try {
    const existingTopics = existingQuestions.map(q => q.question).join('; ');
    const prompt = `
Generate exactly ${5 - existingQuestions.length} additional multiple-choice questions about "${topic}" that are different from these existing questions: ${existingTopics}

Format each question as:
Q. [Question text]
A) [Option A]
B) [Option B] 
C) [Option C]
D) [Option D]
Correct: [A/B/C/D]
Explanation: [Brief explanation]

Make questions specific to ${topic} and test different aspects of the subject.`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    
    const additionalQuestions = [];
    const questions = responseText.split(/Q\d*[\.\:]/gi).filter(q => q.trim());
    
    questions.forEach((q) => {
      const questionMatch = q.match(/(.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)\n[A-D][\)\:](.*?)(?:\nCorrect[:\s]*([A-D])|$)/s);
      
      if (questionMatch) {
        const [, question, optionA, optionB, optionC, optionD, correct] = questionMatch;
        additionalQuestions.push({
          question: question.trim(),
          options: [
            optionA.trim(),
            optionB.trim(),
            optionC.trim(),
            optionD.trim()
          ],
          correctAnswer: correct || 'A',
          explanation: q.match(/Explanation[:\s]*(.*?)(?:\n|$)/s)?.[1]?.trim() || 'Correct answer explanation.'
        });
      }
    });

    return [...existingQuestions, ...additionalQuestions];
  } catch (error) {
    console.error('Error generating additional questions:', error);
    return existingQuestions;
  }
}

// Enhanced fallback study guide
function generateFallbackStudyGuide(topic) {
  return {
    studyNotes: `# Study Guide: ${topic}

I apologize, but I encountered an issue generating a comprehensive study guide for "${topic}". However, here are some general study strategies you can apply:

## Study Strategies for ${topic}:

1. **Break it down**: Divide the topic into smaller, manageable sections
2. **Create summaries**: Write key points in your own words
3. **Practice actively**: Apply concepts through exercises and examples
4. **Use multiple resources**: Consult textbooks, online resources, and practice materials
5. **Review regularly**: Spaced repetition helps with long-term retention

## Key Areas to Focus On:
- Fundamental concepts and definitions
- Practical applications and examples
- Common problem-solving approaches
- Important formulas or principles (if applicable)

## Study Tips:
- Create concept maps or diagrams
- Practice with sample problems
- Form study groups for discussion
- Teach others to test your understanding

Please try being more specific with your topic or break it down into smaller components for better results.`,
    
    resources: [
      `General Study Tips for ${topic} - Comprehensive study strategies and techniques`,
      `Academic Resources for ${topic} - Textbooks, papers, and educational materials`,
      `Practice Problems for ${topic} - Exercises and examples to reinforce learning`
    ],
    
    quiz: [
      {
        question: `What is the most effective way to study ${topic}?`,
        options: [
          "Break it down into smaller, manageable sections",
          "Read everything at once without taking breaks",
          "Only focus on memorizing facts",
          "Avoid practicing with examples"
        ],
        correctAnswer: "A",
        explanation: "Breaking down complex topics into smaller sections makes learning more manageable and effective."
      },
      {
        question: `Which study technique is most beneficial for understanding ${topic}?`,
        options: [
          "Passive reading only",
          "Active practice and application",
          "Avoiding examples and exercises",
          "Studying only theoretical concepts"
        ],
        correctAnswer: "B",
        explanation: "Active practice and application help reinforce understanding and improve retention."
      },
      {
        question: `How often should you review material when studying ${topic}?`,
        options: [
          "Only once before the exam",
          "Multiple times using spaced repetition",
          "Only when you feel like it",
          "Never review, just read once"
        ],
        correctAnswer: "B",
        explanation: "Regular review using spaced repetition is proven to improve long-term retention."
      }
    ]
  };
}


module.exports = { 
    TextPrompt, 
    ImagePrompt, 
    analyzeWriting, 
    generateStudyGuide 
};