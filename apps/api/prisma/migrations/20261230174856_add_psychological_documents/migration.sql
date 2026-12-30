-- CreateTable
CREATE TABLE "psychological_documents" (
    "id" UUID NOT NULL,
    "care_record_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_at" TIMESTAMPTZ,
    "page" JSONB,

    CONSTRAINT "psychological_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_deliveries" (
    "document_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "recipient" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "protocol_signed" BOOLEAN NOT NULL,
    "interview" BOOLEAN NOT NULL,
    "interview_reason" TEXT,
    "saved_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_deliveries_pkey" PRIMARY KEY ("document_id")
);

-- CreateIndex
CREATE INDEX "psychological_documents_care_record_id_idx" ON "psychological_documents"("care_record_id");

-- AddForeignKey
ALTER TABLE "psychological_documents" ADD CONSTRAINT "psychological_documents_care_record_id_fkey" FOREIGN KEY ("care_record_id") REFERENCES "care_records"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_deliveries" ADD CONSTRAINT "document_deliveries_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "psychological_documents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
