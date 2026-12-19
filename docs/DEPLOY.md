# Deploying WinterWise

Region: **ap-south-1 (Mumbai)**.

Live (Dec 17, 2026): web https://main.d3om0hsjsj0yo0.amplifyapp.com · API https://9zfvpr9h9j.execute-api.ap-south-1.amazonaws.com

## 1. API (AWS SAM)
Private settings (sender email) live in `samconfig.local.toml` (git-ignored). Deploy with `npm run deploy:aws`: it runs the tests and the build first and stops if either fails. Never run plain `sam build` (it cannot find esbuild) followed by `sam deploy`: a failed build leaves an empty `.aws-sam/build`, and the deploy then uploads raw TypeScript.

```bash
aws sso login                      # or any credentials for the team account
npm ci
npm run build:aws                  # sam build with the project's esbuild
sam deploy --parameter-overrides \
  RouteProvider=amazon \
  BedrockModelId=<model or inference profile id> \
  SenderEmail=<SES-verified address> \
  AppUrl=<Amplify URL>
```
The `ApiUrl` output is the API base URL.

Before the first deploy:
- **Bedrock:** pick a model available to the account in Mumbai (an India or global cross-Region inference profile) and make sure it can be invoked. Leave `BedrockModelId` empty to use template answers only.
- **SES:** verify the sender address (`aws sesv2 create-email-identity --email-identity <address>`). In the SES sandbox, recipients must be verified too.
- **Amazon Location:** no setup; the functions call `geo-routes:CalculateRoutes` with their own role. If it fails for a route, OSRM is used.

## 2. Web app (AWS Amplify Hosting)
Current: manual deploys (no Git connection needed):
```bash
scripts/deploy-web.sh <amplify-app-id>   # builds with the stack's ApiUrl, uploads, waits
```
First time: `aws amplify create-app --name winterwise --platform WEB` and `aws amplify create-branch --app-id <id> --branch-name main`.
Alternative: connect the GitHub repo in the Amplify console; it picks up `amplify.yml` (set `VITE_API_URL`).
Keep `AppUrl` in `samconfig.toml` equal to the Amplify URL so email links point to it.

## 3. Check
- Open the Amplify URL, plan Delhi → Agra, save a trip with a verified email, press "Check again now", and confirm the email arrives.
- CloudWatch Logs: `/aws/lambda/winterwise-*`.

## Cost guard
Set an AWS Budget of $5 with an email alert before deploying.
