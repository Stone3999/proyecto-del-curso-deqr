import { initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getMessaging } from 'firebase-admin/messaging';
import { logger } from 'firebase-functions';
import { onValueCreated } from 'firebase-functions/v2/database';

const app = initializeApp({
  databaseURL: 'https://uteq-test-aefde-default-rtdb.firebaseio.com'
});
const database = getDatabase(app);

interface Subscription {
  token?: unknown;
}

interface Post {
  title?: unknown;
}

const MAX_MULTICAST_TOKENS = 500;

export const notifyOnPostCreated = onValueCreated(
  {
    ref: '/post/{postId}',
    instance: 'uteq-test-aefde-default-rtdb'
  },
  async (event) => {
    const post = event.data.val() as Post | null;
    const title = typeof post?.title === 'string' ? post.title.trim() : '';
    const subscriptionsSnapshot = await database.ref('subscriptions').get();
    const subscriptions = subscriptionsSnapshot.val() as Record<string, Subscription> | null;

    const recipients = Object.entries(subscriptions || {}).flatMap(([key, subscription]) => {
      return typeof subscription?.token === 'string' && subscription.token
        ? [{ key, token: subscription.token }]
        : [];
    });

    if (recipients.length === 0) {
      logger.info('No FCM subscriptions found for the new post.', { postId: event.params.postId });
      return;
    }

    const messaging = getMessaging(app);
    let sentCount = 0;
    let failedCount = 0;

    for (let offset = 0; offset < recipients.length; offset += MAX_MULTICAST_TOKENS) {
      const batch = recipients.slice(offset, offset + MAX_MULTICAST_TOKENS);
      const response = await messaging.sendEachForMulticast({
        tokens: batch.map(({ token }) => token),
        notification: {
          title: 'Nueva publicación en UTEQGram',
          body: title || 'Hay una nueva publicación en el feed.'
        },
        data: { url: '/' }
      });

      sentCount += response.successCount;
      failedCount += response.failureCount;

      const invalidSubscriptionKeys = response.responses.flatMap((result, index) => {
        const code = result.error?.code;
        return code === 'messaging/invalid-registration-token' ||
          code === 'messaging/registration-token-not-registered'
          ? [batch[index].key]
          : [];
      });

      await Promise.all(
        invalidSubscriptionKeys.map((key) => database.ref(`subscriptions/${key}`).remove())
      );
    }

    logger.info('FCM notification sent for new post.', {
      postId: event.params.postId,
      sentCount,
      failedCount
    });
  }
);
