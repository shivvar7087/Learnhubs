import os
from io import BytesIO
from pathlib import Path
from urllib.parse import quote
from uuid import uuid4

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, IndirectObject
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .auth_routes import router as auth_router
from .database import Base, engine, get_db
from .models import Course, Resource
from .rate_limits import limiter
from .schemas import CourseCreate, CourseOut, CourseUpdate, ResourceOut, ResourceUpdate
from .security import jwt_secret, require_admin
from .seed import seed_database
from .storage import storage, storage_error

app=FastAPI(title='LearnHubs API',version='1.0.0')
default_origins=['https://www.learnhubs.in','https://learnhubs.in','https://shivvar7087.github.io','http://localhost:5173','http://127.0.0.1:5173']
configured_origins=[origin.strip() for origin in os.getenv('FRONTEND_ORIGINS','').split(',') if origin.strip()]
origins=list(dict.fromkeys(default_origins+configured_origins))
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=True,allow_methods=['*'],allow_headers=['*'])
app.state.limiter=limiter
app.add_exception_handler(RateLimitExceeded,_rate_limit_exceeded_handler)
app.include_router(auth_router)

FAVICON_SVG='''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#3269d8"/><path d="m10 26 22-12 22 12-22 12-22-12Z" fill="#fff"/><path d="M19 32v10c8 7 18 7 26 0V32l-13 7-13-7Z" fill="#dce8ff"/><path d="M53 27v13" stroke="#fff" stroke-linecap="round" stroke-width="3"/></svg>'''


@app.get('/favicon.ico', include_in_schema=False)
def favicon():
    return Response(content=FAVICON_SVG,media_type='image/svg+xml',headers={'Cache-Control':'public, max-age=86400'})


MAX_PDF_BYTES=20*1024*1024
MAX_UPLOAD_REQUEST_BYTES=MAX_PDF_BYTES+1024*1024


@app.middleware("http")
async def guard_upload_request_size(request:Request,call_next):
    is_upload=(request.method=="POST" and request.url.path=="/api/resources") or (request.method=="PUT" and request.url.path.startswith("/api/resources/") and request.url.path.endswith("/file"))
    if is_upload:
        length=request.headers.get("content-length")
        if length is None:
            return JSONResponse(status_code=411,content={"detail":"Upload requests must include a Content-Length header."})
        try:
            request_size=int(length)
        except ValueError:
            return JSONResponse(status_code=400,content={"detail":"Invalid Content-Length header."})
        if request_size>MAX_UPLOAD_REQUEST_BYTES:
            return JSONResponse(status_code=413,content={"detail":"Upload request exceeds the 20 MiB file limit."})
    return await call_next(request)


MAX_PDF_PAGES=500
DANGEROUS_PDF_KEYS={'/JavaScript','/JS','/OpenAction','/AA','/Launch','/EmbeddedFiles','/RichMedia','/SubmitForm','/ImportData','/GoToR'}


def inspect_pdf(filename:str,content_type:str,contents:bytes)->int:
    if Path(filename).suffix.lower()!='.pdf':
        raise HTTPException(status_code=415,detail='Only PDF files can be uploaded.')
    if content_type not in {'application/pdf','application/octet-stream'}:
        raise HTTPException(status_code=415,detail='The uploaded file must have PDF content.')
    if not contents.startswith(b'%PDF-'):
        raise HTTPException(status_code=415,detail='The uploaded file is not a valid PDF.')
    try:
        reader=PdfReader(BytesIO(contents),strict=True)
        if reader.is_encrypted:
            raise HTTPException(status_code=415,detail='Encrypted PDFs are not accepted.')
        page_count=len(reader.pages)
        if page_count<1 or page_count>MAX_PDF_PAGES:
            raise HTTPException(status_code=413,detail=f'PDFs must contain between 1 and {MAX_PDF_PAGES} pages.')
        visited=set()
        node_count=0
        def inspect_object(value):
            nonlocal node_count
            node_count+=1
            if node_count>100000:
                raise ValueError('PDF object graph is too large.')
            if isinstance(value,IndirectObject):
                identity=(value.idnum,value.generation)
                if identity in visited:return
                visited.add(identity)
                value=value.get_object()
            if isinstance(value,DictionaryObject):
                for key,child in value.items():
                    if str(key) in DANGEROUS_PDF_KEYS:
                        raise HTTPException(status_code=415,detail='PDFs with scripts, launch actions, or embedded files are not accepted.')
                    inspect_object(child)
            elif isinstance(value,ArrayObject):
                for child in value:inspect_object(child)
        inspect_object(reader.trailer)
        return page_count
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=415,detail='The PDF structure could not be safely inspected.')


@app.on_event('startup')
def initialize_database():
    jwt_secret()
    Base.metadata.create_all(bind=engine)
    with Session(engine) as db:seed_database(db)


def resource_json(item:Resource):
    return ResourceOut.model_validate(item)


def remove_resource_file(file_path: str | None) -> None:
    if not file_path:
        return
    if file_path.startswith("resources/") and ".." not in Path(file_path).parts:
        try:
            storage.delete(file_path)
        except Exception:
            # The database row is already committed as deleted. Keep this
            # cleanup best effort so a storage outage cannot undo that action.
            pass
        return
    try:
        Path(file_path).unlink(missing_ok=True)
    except OSError:
        pass


def pdf_file_response(contents: bytes, filename: str, download: bool) -> Response:
    if not contents.startswith(b"%PDF-"):
        raise HTTPException(status_code=422, detail="The stored PDF is invalid or corrupted.")
    try:
        reader = PdfReader(BytesIO(contents), strict=True)
        if reader.is_encrypted or len(reader.pages) < 1:
            raise ValueError("PDF is encrypted or has no pages.")
    except Exception:
        raise HTTPException(status_code=422, detail="The stored PDF is invalid or corrupted.")

    disposition = "attachment" if download else "inline"
    safe_filename = Path(filename or "resource.pdf").name
    fallback_filename = safe_filename.encode("ascii", "ignore").decode() or "resource.pdf"
    fallback_filename = "".join(
        character if character.isalnum() or character in " ._-" else "_"
        for character in fallback_filename
    )
    return Response(
        content=contents,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'{disposition}; filename="{fallback_filename}"; filename*=UTF-8\'\'{quote(safe_filename, safe="")}',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


def storage_object_missing(error: Exception) -> bool:
    error_text = str(error).lower()
    if "bucket" in error_text and ("not found" in error_text or "does not exist" in error_text):
        return False
    try:
        if int(getattr(error, "status_code", 0)) == 404:
            return True
    except (TypeError, ValueError):
        pass
    if "object not found" in error_text:
        return True
    return False


@app.api_route('/', methods=['GET','HEAD'])
def api_root():
    return {'service':'LearnHubs API','docs':'/docs','health':'/api/health'}


@app.get('/api/health')
def health(db:Session=Depends(get_db)):
    db.execute(select(1))
    return {'status':'ok','database':'connected'}


@app.get('/api/courses',response_model=list[CourseOut])
def list_courses(db:Session=Depends(get_db)):
    return db.scalars(select(Course).order_by(Course.semester,Course.name)).all()


@app.post('/api/courses',response_model=CourseOut,status_code=201)
def create_course(payload:CourseCreate,admin=Depends(require_admin),db:Session=Depends(get_db)):
    values=payload.model_dump()
    values['id']=values['id'] or f"course-{uuid4().hex[:12]}"
    values['code']=values['code'].strip().upper()
    course=Course(**values)
    db.add(course)
    try:db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409,detail='A course already uses that code.')
    db.refresh(course)
    return course


@app.patch('/api/courses/{course_id}',response_model=CourseOut)
def update_course(course_id:str,payload:CourseUpdate,admin=Depends(require_admin),db:Session=Depends(get_db)):
    course=db.get(Course,course_id)
    if course is None:raise HTTPException(status_code=404,detail='Course not found.')
    values=payload.model_dump(exclude_unset=True)
    if 'code' in values and values['code'] is not None:
        values['code']=values['code'].strip().upper()
    old_name=course.name
    for key,value in values.items():
        setattr(course,key,value)
    db.flush()
    if 'name' in values or 'code' in values:
        resources=db.scalars(select(Resource).where(Resource.course==old_name)).all()
        for resource in resources:
            if 'name' in values:resource.course=course.name
            if 'code' in values:resource.code=course.code
    try:db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409,detail='A course already uses that code.')
    db.refresh(course)
    return course


@app.delete('/api/courses/{course_id}',status_code=204)
async def delete_course(course_id:str,admin=Depends(require_admin),db:Session=Depends(get_db)):
    course=db.get(Course,course_id)
    if course is None:raise HTTPException(status_code=404,detail='Course not found.')
    resources=db.scalars(select(Resource).where(Resource.course==course.name)).all()
    file_paths=[resource.file_path for resource in resources if resource.file_path]
    for resource in resources:
        db.delete(resource)
    db.delete(course)
    db.commit()
    from starlette.concurrency import run_in_threadpool
    for file_path in file_paths:await run_in_threadpool(remove_resource_file,file_path)


@app.get('/api/resources',response_model=list[ResourceOut])
def list_resources(db:Session=Depends(get_db)):
    rows=db.scalars(select(Resource).order_by(Resource.title)).all()
    return [resource_json(item) for item in rows]


@app.post('/api/resources',response_model=ResourceOut,status_code=201)
@limiter.limit('10/hour')
async def upload_resource(
    request:Request,response:Response,title:str=Form(...),course:str=Form(...),code:str=Form(...),resource_type:str=Form(...,alias='type'),
    paper_year:str=Form(''),file:UploadFile=File(...),admin=Depends(require_admin),db:Session=Depends(get_db)
):
    filename=Path(file.filename or 'resource.pdf').name
    contents=await file.read(MAX_PDF_BYTES+1)
    if len(contents)>MAX_PDF_BYTES:raise HTTPException(status_code=413,detail='PDF must be 20 MB or smaller.')
    from starlette.concurrency import run_in_threadpool
    pages=await run_in_threadpool(inspect_pdf,filename,file.content_type or '',contents)
    resource_id=f"res-{uuid4().hex}"
    from starlette.concurrency import run_in_threadpool
    try:file_path=await run_in_threadpool(storage.upload,resource_id,contents)
    except Exception:raise storage_error()
    item=Resource(id=resource_id,title=title.strip(),course=course.strip(),code=code.strip().upper(),type=resource_type,paper_year=paper_year or '',pages=pages,date='Just added',size=f'{len(contents)/1024/1024:.2f} MB',file_name=filename,file_path=file_path,uploaded=True)
    db.add(item)
    try:db.commit()
    except Exception:
        db.rollback()
        try:await run_in_threadpool(storage.delete,file_path)
        except Exception:pass
        raise
    db.refresh(item)
    return resource_json(item)


@app.patch('/api/resources/{resource_id}',response_model=ResourceOut)
def update_resource(resource_id:str,payload:ResourceUpdate,admin=Depends(require_admin),db:Session=Depends(get_db)):
    item=db.get(Resource,resource_id)
    if item is None:raise HTTPException(status_code=404,detail='Resource not found.')
    for key,value in payload.model_dump(exclude_unset=True).items():
        setattr(item,'paper_year' if key=='paper_year' else key,value)
    db.commit()
    db.refresh(item)
    return resource_json(item)


@app.put('/api/resources/{resource_id}/file',response_model=ResourceOut)
@limiter.limit('10/hour')
async def replace_resource_file(request:Request,response:Response,resource_id:str,file:UploadFile=File(...),admin=Depends(require_admin),db:Session=Depends(get_db)):
    item=db.get(Resource,resource_id)
    if item is None:raise HTTPException(status_code=404,detail='Resource not found.')
    filename=Path(file.filename or 'resource.pdf').name
    contents=await file.read(MAX_PDF_BYTES+1)
    if len(contents)>MAX_PDF_BYTES:raise HTTPException(status_code=413,detail='PDF must be 20 MB or smaller.')
    from starlette.concurrency import run_in_threadpool
    pages=await run_in_threadpool(inspect_pdf,filename,file.content_type or '',contents)
    from starlette.concurrency import run_in_threadpool
    try:new_path=await run_in_threadpool(storage.upload,resource_id,contents)
    except Exception:raise storage_error()
    old_path=item.file_path
    item.file_path=new_path;item.file_name=filename;item.size=f'{len(contents)/1024/1024:.2f} MB';item.pages=pages;item.uploaded=True
    try:db.commit()
    except Exception:
        db.rollback()
        try:await run_in_threadpool(storage.delete,new_path)
        except Exception:pass
        raise
    db.refresh(item)
    if old_path:await run_in_threadpool(remove_resource_file,old_path)
    return resource_json(item)


@app.delete('/api/resources/{resource_id}',status_code=204)
async def delete_resource(resource_id:str,admin=Depends(require_admin),db:Session=Depends(get_db)):
    item=db.get(Resource,resource_id)
    if item is None:raise HTTPException(status_code=404,detail='Resource not found.')
    file_path=item.file_path
    db.delete(item)
    db.commit()
    from starlette.concurrency import run_in_threadpool
    await run_in_threadpool(remove_resource_file,file_path)


@app.get('/api/resources/{resource_id}/file')
async def get_resource_file(resource_id:str,download:bool=False,db:Session=Depends(get_db)):
    item=db.get(Resource,resource_id)
    if item is None:raise HTTPException(status_code=404,detail='Resource not found.')
    if not item.file_path:raise HTTPException(status_code=404,detail='No PDF has been uploaded for this resource.')
    if item.file_path.startswith('resources/'):
        from starlette.concurrency import run_in_threadpool
        try:contents=await run_in_threadpool(storage.download,item.file_path)
        except Exception as error:
            if storage_object_missing(error):raise HTTPException(status_code=404,detail='The PDF file was not found in storage.')
            raise storage_error()
        return await run_in_threadpool(pdf_file_response,contents,item.file_name or 'resource.pdf',download)
    path=Path(item.file_path)
    if not path.is_file():raise HTTPException(status_code=404,detail='This is a sample resource without a stored PDF.')
    from starlette.concurrency import run_in_threadpool
    try:contents=await run_in_threadpool(path.read_bytes)
    except OSError:raise storage_error()
    return await run_in_threadpool(pdf_file_response,contents,item.file_name or path.name,download)
