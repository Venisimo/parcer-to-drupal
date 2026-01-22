"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCaptchaPage = isCaptchaPage;
function isCaptchaPage(html) {
    if (!html)
        return true;
    const patterns = [
        /Verifying you are human/i,
        /cf-turnstile/i,
        /challenge/i,
        /security of your connection/i,
        /captcha/i,
        /cloudflare/i,
    ];
    for (const p of patterns) {
        if (p.test(html))
            return true;
    }
    // common indicator elements
    if (/<input[^>]+name=["']cf-turnstile-response["']/i.test(html))
        return true;
    if (html.includes("cf-turnstile"))
        return true;
    return false;
}
