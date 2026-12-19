function welcomeMessage(user) {
  const base =
    process.env.FRONTEND_URL_PROD ||
    process.env.FRONTEND_URL_DEV ||
    "https://snap-solve-ecodejr.vercel.app";
  return {
    to: user.email,
    category: "welcome",
    subject: "Welcome to SnapSolve — your next clear step starts here",
    text: `Hi ${user.username || "there"},\n\nThanks for joining SnapSolve. We’re glad you’re here. You don’t need to know all the answers to get started — bring one question and take it a step at a time.\n\nHere’s a quick way to find your feet:\n\n1. Open Today for your study starting point and recent work.\n2. Use Capture to type or photograph a question. Review the text, try a hint, and work through the explanation. Step checks currently support linear equations in x.\n3. Choose New activity to talk with the tutor, create a study guide and quiz, or get feedback on your writing.\n4. Keep notes and source material in Subjects. Find saved work, conversations, mistakes, and downloaded text copies in Library.\n5. Use Practice for another attempt and scheduled reviews. Progress shows your recorded activity without inventing a mastery score.\n\nYour study space includes a quick tour and a searchable feature guide. You can reopen them from the Study guide link or Settings whenever you need a hand.\n\nStart with the sample question if you’re not sure what to try first. General AI responses can make mistakes, so check important details against a trusted source.\n\nWe’d love to hear how it goes. Use Help & feedback to tell us what helped, what confused you, or what we should improve.\n\nOne step more understood,\nThe SnapSolve Team`,
    action: {
      label: "Show me around SnapSolve",
      url: new URL("/app/guide?tour=1", base).href,
    },
  };
}
module.exports = { welcomeMessage };
