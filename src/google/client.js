import { readFileSync } from 'node:fs';
import { google } from 'googleapis';

export { google };

export const GOOGLE_SCOPES = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/tasks'
];

export function loadAuthorizedClient(tokenFile) {
    const raw = JSON.parse(readFileSync(tokenFile, 'utf8'));
    const clientId = raw.client_id || raw.installed?.client_id || raw.web?.client_id;
    const clientSecret = raw.client_secret || raw.installed?.client_secret || raw.web?.client_secret;
    const oauth2 = new google.auth.OAuth2(clientId, clientSecret);
    oauth2.setCredentials({
        refresh_token: raw.refresh_token,
        access_token: raw.access_token,
        expiry_date: raw.expiry_date,
        scope: raw.scope,
        token_type: raw.token_type
    });
    return oauth2;
}
