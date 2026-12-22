use crate::types::{PipelineError, Result};
use std::collections::HashMap;
use std::sync::LazyLock;
use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime, Duration};
use typst::syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World};
use typst_layout::PagedDocument;

// Embedded open-source (OFL / Bitstream) Arabic & Latin fonts — zero OS font dependencies!
static EMBEDDED_FONT_BYTES: &[&[u8]] = &[
    include_bytes!("../../assets/fonts/Amiri-Regular.ttf"),
    include_bytes!("../../assets/fonts/Amiri-Bold.ttf"),
    include_bytes!("../../assets/fonts/Amiri-Italic.ttf"),
    include_bytes!("../../assets/fonts/Amiri-BoldItalic.ttf"),
    include_bytes!("../../assets/fonts/AmiriQuran.ttf"),
    include_bytes!("../../assets/fonts/NotoKufiArabic-Regular.ttf"),
    include_bytes!("../../assets/fonts/NotoKufiArabic-Bold.ttf"),
    include_bytes!("../../assets/fonts/DejaVuSans.ttf"),
    include_bytes!("../../assets/fonts/DejaVuSans-Bold.ttf"),
    include_bytes!("../../assets/fonts/DejaVuSansMono.ttf"),
];

struct EmbeddedFontStore {
    book: LazyHash<FontBook>,
    fonts: Vec<Font>,
}

static FONT_STORE: LazyLock<EmbeddedFontStore> = LazyLock::new(|| {
    let mut book = FontBook::new();
    let mut fonts = Vec::new();
    for &raw in EMBEDDED_FONT_BYTES {
        let bytes = Bytes::new(raw);
        for font in Font::iter(bytes) {
            book.push(font.info().clone());
            fonts.push(font);
        }
    }
    EmbeddedFontStore {
        book: LazyHash::new(book),
        fonts,
    }
});

static TYPST_LIBRARY: LazyLock<LazyHash<Library>> =
    LazyLock::new(|| LazyHash::new(Library::default()));

struct DocPipeWorld {
    main_id: FileId,
    source: Source,
    files: HashMap<FileId, Bytes>,
}

impl DocPipeWorld {
    fn new(typst_source: String, virtual_files: HashMap<String, Vec<u8>>) -> Self {
        let main_id = RootedPath::new(
            VirtualRoot::Project,
            VirtualPath::new("main.typ").expect("valid main.typ path"),
        )
        .intern();
        let source = Source::new(main_id, typst_source);
        let mut files = HashMap::with_capacity(virtual_files.len());
        for (vpath, data) in virtual_files {
            if let Ok(vp) = VirtualPath::new(vpath) {
                let fid = RootedPath::new(VirtualRoot::Project, vp).intern();
                files.insert(fid, Bytes::new(data));
            }
        }
        Self {
            main_id,
            source,
            files,
        }
    }
}

impl World for DocPipeWorld {
    fn library(&self) -> &LazyHash<Library> {
        &TYPST_LIBRARY
    }

    fn book(&self) -> &LazyHash<FontBook> {
        &FONT_STORE.book
    }

    fn main(&self) -> FileId {
        self.main_id
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.main_id {
            Ok(self.source.clone())
        } else {
            Err(FileError::NotFound(
                id.vpath().get_without_slash().into(),
            ))
        }
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        if id == self.main_id {
            Ok(Bytes::from_string(self.source.text().to_string()))
        } else if let Some(b) = self.files.get(&id) {
            Ok(b.clone())
        } else {
            Err(FileError::NotFound(
                id.vpath().get_without_slash().into(),
            ))
        }
    }

    fn font(&self, index: usize) -> Option<Font> {
        FONT_STORE.fonts.get(index).cloned()
    }

    fn today(&self, _offset: Option<Duration>) -> Option<Datetime> {
        None
    }
}

pub(super) fn compile_typst_to_paged(
    typst_source: String,
    vfiles: HashMap<String, Vec<u8>>,
) -> Result<PagedDocument> {
    let world = DocPipeWorld::new(typst_source, vfiles);
    let warned = typst::compile::<PagedDocument>(&world);
    warned.output.map_err(|errors| {
        let joined = errors
            .iter()
            .map(|e| e.message.to_string())
            .collect::<Vec<_>>()
            .join("; ");
        PipelineError::MarkdownPdf(format!("Typst compile error: {joined}"))
    })
}
