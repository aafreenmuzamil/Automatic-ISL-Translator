import React, { useState } from 'react';
import { Hand, ImageOff, Info } from 'lucide-react';
import { resolveAssetUrl } from '../services/api';
import { StatusIndicator } from './StatusIndicator';

function SafeSignImage({ src, alt, className }) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div className="broken-asset-fallback">
        <ImageOff size={24} aria-hidden="true" />
        <span>Sign unavailable</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

export function SignOutput({ status, translation }) {
  const hasTranslation = Boolean(translation);
  const isReadyVisual =
    hasTranslation &&
    (translation.matchType === 'phrase' || translation.matchType === 'letters');

  return (
    <section className="panel panel--output" aria-labelledby="sign-output-heading">
      <div className="panel__header">
        <div>
          <h2 id="sign-output-heading" className="panel__title">
            ISL Visual Output
          </h2>
          <p className="panel__description">
            {isReadyVisual
              ? 'Sign translation ready'
              : 'Animated Indian Sign Language visual display'}
          </p>
        </div>
        <StatusIndicator status={status} />
      </div>

      <div className="visual-stage visual-stage--prominent">
        {!hasTranslation && (
          <div className="empty-stage">
            <div className="empty-stage__icon" aria-hidden="true">
              <Hand size={32} />
            </div>
            <p className="empty-stage__title">Waiting for speech</p>
            <p className="empty-stage__hint">
              Start listening to display the matching Indian Sign Language visual.
            </p>
          </div>
        )}

        {hasTranslation && translation.matchType === 'phrase' && translation.phraseAsset && (
          <div className="phrase-output" key={translation.phraseAsset.url}>
            <div className="gif-frame gif-frame--prominent">
              <SafeSignImage
                src={resolveAssetUrl(translation.phraseAsset.url)}
                alt="Indian Sign Language animation"
                className="gif-frame__img gif-frame__img--prominent"
              />
            </div>
          </div>
        )}

        {hasTranslation &&
          translation.matchType === 'letters' &&
          translation.letterAssets?.length > 0 && (
            <div className="letters-output">
              <div className="letters-grid" role="list" aria-label="Indian Sign Language alphabet sequence">
                {translation.letterAssets.map((item, idx) => (
                  <div className="letter-card" role="listitem" key={`${item.url}-${idx}`}>
                    <SafeSignImage
                      src={resolveAssetUrl(item.url)}
                      alt="Indian Sign Language alphabet sign"
                      className="letter-card__img"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

        {hasTranslation && translation.matchType === 'none' && (
          <div className="empty-stage">
            <div className="empty-stage__icon" aria-hidden="true">
              <Info size={28} />
            </div>
            <p className="empty-stage__title">Sign not available for this phrase yet.</p>
          </div>
        )}
      </div>
    </section>
  );
}
