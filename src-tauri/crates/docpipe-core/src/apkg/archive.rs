use super::database::CollectionBuildResult;
use crate::cancel::CancelToken;
use crate::types::{PipelineError, PipelineStage, Result, StageProgressEvent};
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::ZipWriter;

/// Write `collection.anki2`, `media`, and media blobs into an `.apkg` ZIP archive,
/// cleaning up any partial output file if cancelled or if an error occurs.
pub(super) fn write_apkg_zip<FProg>(
    collection: CollectionBuildResult,
    output_path: &Path,
    cancel: &CancelToken,
    on_progress: &mut FProg,
) -> Result<()>
where
    FProg: FnMut(StageProgressEvent),
{
    cancel.check()?;
    let total_blobs = collection.media_blobs.len();

    let zip_result: Result<()> = (|| {
        let file = std::fs::File::create(output_path)?;
        let mut zip = ZipWriter::new(file);
        let zip_opts =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);

        zip.start_file("collection.anki2", zip_opts)
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        zip.write_all(&collection.db_bytes)?;

        let media_json = serde_json::to_string(&collection.media_manifest)?;
        zip.start_file("media", zip_opts)
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        zip.write_all(media_json.as_bytes())?;

        for (idx, (key, data)) in collection.media_blobs.into_iter().enumerate() {
            cancel.check()?;
            on_progress(StageProgressEvent {
                stage: PipelineStage::Anki,
                status: "running".to_string(),
                current: idx,
                total: total_blobs,
                percent: 65.0 + (idx as f32 / total_blobs.max(1) as f32) * 30.0,
                message: format!("Packaging media {}/{total_blobs} into .apkg...", idx + 1),
            });
            zip.start_file(&key, zip_opts)
                .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
            zip.write_all(&data)?;
        }

        cancel.check()?;
        zip.finish()
            .map_err(|e| PipelineError::ApkgExport(e.to_string()))?;
        Ok(())
    })();

    if let Err(err) = zip_result {
        let _ = std::fs::remove_file(output_path);
        return Err(err);
    }

    Ok(())
}
