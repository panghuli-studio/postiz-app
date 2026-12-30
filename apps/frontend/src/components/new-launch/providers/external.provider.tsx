'use client';

import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { Button } from '@gitroom/react/form/button';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { useToaster } from '@gitroom/react/toaster/toaster';
import copy from 'copy-to-clipboard';
import { manualClipboard } from '@gitroom/helpers/utils/manual.clipboard';
import { PostComment, withProvider } from './high.order.provider';

function ManualHandoff() {
  const { integration, value } = useIntegration();
  const t = useT();
  const toaster = useToaster();
  const content = value.map((item) => item.content).join('\n\n');
  const url = integration?.handoffUrl;
  return (
    <div className="flex flex-col gap-3">
      <p>
        {t(
          'manual_channel_notice',
          'Scheduling sends a reminder. Add media and publish in the official editor.'
        )}
      </p>
      <div className="flex items-center gap-3 flex-wrap">
        <Button
          secondary
          disabled={!content}
          onClick={() => {
            const { text, html } = manualClipboard(
              content,
              integration?.editor
            );
            if (
              text &&
              copy(text, {
                format: 'text/plain',
                onCopy: (data) => {
                  if (html) (data as DataTransfer).setData('text/html', html);
                },
              })
            )
              toaster.show(t('manual_copied', 'Content copied'), 'success');
            else
              toaster.show(
                t('manual_copy_failed', 'Could not copy content'),
                'warning'
              );
          }}
        >
          {t('manual_copy', 'Copy content')}
        </Button>
        {url ? (
          <a
            className="underline"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('manual_open', 'Open official editor')} ↗
          </a>
        ) : (
          <span>{t('manual_unavailable', 'Platform unavailable')}</span>
        )}
      </div>
    </div>
  );
}

export default withProvider({
  postComment: PostComment.POST,
  comments: false,
  minimumCharacters: [],
  SettingsComponent: ManualHandoff,
  CustomPreviewComponent: undefined,
  stripLinks: false,
  maximumCharacters: 100000,
});
