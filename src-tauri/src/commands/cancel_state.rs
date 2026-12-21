use docpipe_core::{CancelToken, PipelineError};
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::State;
use uuid::Uuid;

pub const EVENT_STAGE_PROGRESS: &str = "pipeline://stage-progress";
pub const EVENT_IMAGE_READY: &str = "pipeline://image-ready";

const MAX_RECENT_CANCELLED_IDS: usize = 64;

#[derive(Default)]
struct CancelRegistry {
    next_reg_id: u64,
    active: HashMap<u64, (String, CancelToken)>,
    cancelled_order: VecDeque<String>,
    cancelled_set: HashSet<String>,
}

impl CancelRegistry {
    fn remember_cancelled(&mut self, run_id: String) {
        if self.cancelled_set.insert(run_id.clone()) {
            self.cancelled_order.push_back(run_id);
            while self.cancelled_order.len() > MAX_RECENT_CANCELLED_IDS {
                if let Some(oldest) = self.cancelled_order.pop_front() {
                    self.cancelled_set.remove(&oldest);
                }
            }
        }
    }
}

/// Tauri-managed registry tracking active pipeline runs so any running pipe can be cancelled race-free.
#[derive(Clone, Default)]
pub struct PipelineCancelState {
    inner: Arc<Mutex<CancelRegistry>>,
}

pub(super) struct CancelGuard {
    state: PipelineCancelState,
    reg_id: u64,
    token: CancelToken,
}

impl CancelGuard {
    pub(super) fn token(&self) -> CancelToken {
        self.token.clone()
    }
}

impl Drop for CancelGuard {
    fn drop(&mut self) {
        if let Ok(mut reg) = self.state.inner.lock() {
            reg.active.remove(&self.reg_id);
        }
    }
}

impl PipelineCancelState {
    pub(super) fn register(&self, run_id: Option<String>) -> CancelGuard {
        let key = run_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| Uuid::new_v4().to_string());

        let token = CancelToken::new();
        let mut reg_id = 0;

        if let Ok(mut reg) = self.inner.lock() {
            reg.next_reg_id = reg.next_reg_id.wrapping_add(1);
            reg_id = reg.next_reg_id;
            if reg.cancelled_set.contains(&key) {
                token.cancel();
            } else {
                reg.active.insert(reg_id, (key, token.clone()));
            }
        }

        CancelGuard {
            state: self.clone(),
            reg_id,
            token,
        }
    }

    pub fn cancel(&self, run_id: Option<String>) -> bool {
        let target = run_id
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let mut cancelled_any = false;
        if let Ok(mut reg) = self.inner.lock() {
            match target {
                Some(id) => {
                    reg.remember_cancelled(id.clone());
                    for (k, tok) in reg.active.values() {
                        if k == &id {
                            tok.cancel();
                            cancelled_any = true;
                        }
                    }
                }
                None => {
                    let keys: Vec<String> = reg
                        .active
                        .values()
                        .map(|(k, tok)| {
                            tok.cancel();
                            cancelled_any = true;
                            k.clone()
                        })
                        .collect();
                    for k in keys {
                        reg.remember_cancelled(k);
                    }
                }
            }
        }
        cancelled_any
    }
}

pub(super) fn map_err<E: std::fmt::Display>(err: E) -> String {
    err.to_string()
}

pub(super) fn cancelled_err() -> String {
    PipelineError::Cancelled.to_string()
}

/// Run a blocking pipeline task on Tokio's blocking pool while racing against `token.wait_cancelled()`,
/// so the command returns immediately to the UI upon cancellation while the worker exits at its next checkpoint.
pub(super) async fn run_blocking_cancellable<T, F>(
    token: CancelToken,
    task: F,
) -> std::result::Result<T, String>
where
    T: Send + 'static,
    F: FnOnce(CancelToken) -> std::result::Result<T, String> + Send + 'static,
{
    if token.is_cancelled() {
        return Err(cancelled_err());
    }
    let worker_token = token.clone();
    let handle = tokio::task::spawn_blocking(move || task(worker_token));
    tokio::pin!(handle);
    tokio::select! {
        biased;
        _ = token.wait_cancelled() => Err(cancelled_err()),
        res = &mut handle => {
            if token.is_cancelled() {
                Err(cancelled_err())
            } else {
                res.map_err(map_err)?
            }
        }
    }
}

pub(super) fn work_session_dir(prefix: &str) -> PathBuf {
    std::env::temp_dir()
        .join("docpipe-work")
        .join(format!("{prefix}-{}", Uuid::new_v4()))
}

#[tauri::command]
pub fn cancel_pipeline(
    cancel_state: State<'_, PipelineCancelState>,
    run_id: Option<String>,
) -> bool {
    cancel_state.cancel(run_id)
}
