import {
  defineSignal,
  proxyActivities,
  setHandler,
  sleep,
} from '@temporalio/workflow';
import type { PostActivity } from '../activities/post.activity';

const { manualReminder, inAppNotification } = proxyActivities<PostActivity>({
  startToCloseTimeout: '1 minute',
  retry: { maximumAttempts: 3 },
});

export async function manualPostWorkflow({
  organizationId,
  postId,
}: {
  organizationId: string;
  postId: string;
}) {
  setHandler(defineSignal('poke'), () => {});
  for (;;) {
    const result = await manualReminder(organizationId, postId);
    if (!result) return;
    if (result.wait) {
      await sleep(result.wait);
      continue;
    }
    await inAppNotification(
      organizationId,
      'Manual publishing reminder',
      'Your post for ' +
        result.channel +
        ' is back in Drafts. Open the official editor to publish it.',
      false,
      false,
      'info'
    );
    return;
  }
}
