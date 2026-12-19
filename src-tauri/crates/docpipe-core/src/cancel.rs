use crate::types::{PipelineError, Result};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::sync::watch;

/// Cooperative cancellation token shared across synchronous (`spawn_blocking`) and async pipeline stages.
#[derive(Clone)]
pub struct CancelToken {
    cancelled: Arc<AtomicBool>,
    tx: Arc<watch::Sender<bool>>,
}

impl Default for CancelToken {
    fn default() -> Self {
        Self::new()
    }
}

impl std::fmt::Debug for CancelToken {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("CancelToken")
            .field("cancelled", &self.is_cancelled())
            .finish()
    }
}

impl CancelToken {
    pub fn new() -> Self {
        let (tx, _rx) = watch::channel(false);
        Self {
            cancelled: Arc::new(AtomicBool::new(false)),
            tx: Arc::new(tx),
        }
    }

    /// Signal cancellation to all clones of this token. Idempotent.
    pub fn cancel(&self) {
        if !self.cancelled.swap(true, Ordering::SeqCst) {
            let _ = self.tx.send(true);
        }
    }

    /// Returns `true` if cancellation has been requested.
    pub fn is_cancelled(&self) -> bool {
        self.cancelled.load(Ordering::SeqCst)
    }

    /// Returns `Err(PipelineError::Cancelled)` if cancelled, otherwise `Ok(())`.
    pub fn check(&self) -> Result<()> {
        if self.is_cancelled() {
            Err(PipelineError::Cancelled)
        } else {
            Ok(())
        }
    }

    /// Asynchronously resolves as soon as this token is cancelled (race-free via `tokio::sync::watch`).
    pub async fn wait_cancelled(&self) {
        let mut rx = self.tx.subscribe();
        if *rx.borrow() || self.is_cancelled() {
            return;
        }
        let _ = rx.wait_for(|&v| v).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sync_cancel_check_transitions_cleanly() {
        let token = CancelToken::new();
        assert!(!token.is_cancelled());
        assert!(token.check().is_ok());

        let clone = token.clone();
        clone.cancel();
        assert!(token.is_cancelled());
        assert!(matches!(token.check(), Err(PipelineError::Cancelled)));
    }

    #[tokio::test]
    async fn async_wait_cancelled_resolves_when_cancelled_before_or_after() {
        // Cancelled before awaiting
        let already = CancelToken::new();
        already.cancel();
        already.wait_cancelled().await;

        // Cancelled from another task while awaiting
        let token = CancelToken::new();
        let trigger = token.clone();
        let waiter = tokio::spawn(async move {
            token.wait_cancelled().await;
        });
        tokio::task::yield_now().await;
        trigger.cancel();
        waiter.await.unwrap();
    }
}
