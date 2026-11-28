# UTEQGram Cloud Functions

`notifyOnPostCreated` sends an FCM push notification whenever a new record is
created under `/post/{postId}` in the project's Realtime Database. It sends to
the tokens stored under `/subscriptions` and removes tokens that FCM reports
as expired or invalid.

From the repository root, sign in to the Firebase CLI and deploy:

```sh
npx --yes firebase-tools login
npx --yes firebase-tools deploy --only functions
```

The Firebase project is selected in `.firebaserc`. Cloud Functions use the
project's managed service identity; no service-account key belongs in the
client or repository. Deploying requires the project to use the Blaze plan.
