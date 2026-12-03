package controllers

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"content-calendar-backend/config"
	"content-calendar-backend/models"
	"github.com/gin-gonic/gin"
)

type ContentPlanInput struct {
	PublishDate   string `json:"publish_date" binding:"required"`
	PublishTime   string `json:"publish_time"`
	Format        string `json:"format"`
	ContentPillar string `json:"content_pillar"`
	Platform      string `json:"platform"`
	Concept       string `json:"concept" binding:"required"`
	ScriptDetail  string `json:"script_detail"`
	Caption       string `json:"caption"`
	Reference     string `json:"reference"`
	Progress      string `json:"progress"`
	Goal          string `json:"goal"`
	Notes         string `json:"notes"`
}

type BulkImportPlansRequest struct {
	Plans []ContentPlanInput `json:"plans" binding:"required"`
}

type UpdateProgressRequest struct {
	Progress string `json:"progress" binding:"required"`
}

func normalizeProgress(p string) string {
	trimmed := strings.TrimSpace(p)
	if trimmed == "" {
		return "Draft"
	}
	return trimmed
}

func normalizePlatform(p string) string {
	trimmed := strings.TrimSpace(p)
	if trimmed == "" {
		return "All Sosmed"
	}
	return trimmed
}

func resolveAuthorName(c *gin.Context) (uint, string, bool) {
	userIdVal, exists := c.Get("userId")
	if !exists {
		return 0, "", false
	}
	userId := userIdVal.(uint)

	var user models.User
	authorName := "Pegawai Komdigi"
	if err := config.DB.First(&user, userId).Error; err == nil && user.Name != "" {
		authorName = user.Name
	}
	return userId, authorName, true
}

// GetContentPlans retrieves editorial calendar entries with optional month, year, status, format, pillar, platform, and search filters.
func GetContentPlans(c *gin.Context) {
	monthStr := c.Query("month")
	yearStr := c.Query("year")
	progress := strings.TrimSpace(c.Query("progress"))
	pillar := strings.TrimSpace(c.Query("pillar"))
	platform := strings.TrimSpace(c.Query("platform"))
	format := strings.TrimSpace(c.Query("format"))
	searchQuery := strings.TrimSpace(c.Query("q"))

	dbQuery := config.DB.Model(&models.ContentPlan{})

	if monthStr != "" && yearStr != "" {
		m, errM := strconv.Atoi(monthStr)
		y, errY := strconv.Atoi(yearStr)
		if errM == nil && errY == nil && m >= 1 && m <= 12 {
			prefix := fmt.Sprintf("%04d-%02d-%%", y, m)
			dbQuery = dbQuery.Where("publish_date LIKE ?", prefix)
		}
	} else if yearStr != "" {
		if y, errY := strconv.Atoi(yearStr); errY == nil {
			prefix := fmt.Sprintf("%04d-%%", y)
			dbQuery = dbQuery.Where("publish_date LIKE ?", prefix)
		}
	}

	if progress != "" && progress != "Semua" {
		dbQuery = dbQuery.Where("progress = ?", progress)
	}
	if pillar != "" && pillar != "Semua" {
		dbQuery = dbQuery.Where("content_pillar = ?", pillar)
	}
	if platform != "" && platform != "Semua" {
		dbQuery = dbQuery.Where("platform = ?", platform)
	}
	if format != "" && format != "Semua" {
		dbQuery = dbQuery.Where("format = ?", format)
	}

	if searchQuery != "" {
		pattern := "%" + searchQuery + "%"
		if config.DB.Dialector.Name() == "sqlite" {
			dbQuery = dbQuery.Where("(concept LIKE ? OR caption LIKE ? OR goal LIKE ? OR notes LIKE ? OR reference LIKE ?)", pattern, pattern, pattern, pattern, pattern)
		} else {
			dbQuery = dbQuery.Where("(concept ILIKE ? OR caption ILIKE ? OR goal ILIKE ? OR notes ILIKE ? OR reference ILIKE ?)", pattern, pattern, pattern, pattern, pattern)
		}
	}

	var plans []models.ContentPlan
	if err := dbQuery.Order("publish_date ASC, publish_time ASC, id ASC").Find(&plans).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memuat daftar rencana konten"})
		return
	}

	c.JSON(http.StatusOK, plans)
}

// CreateContentPlan creates a single editorial calendar row.
func CreateContentPlan(c *gin.Context) {
	userId, authorName, ok := resolveAuthorName(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var req ContentPlanInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak lengkap: " + err.Error()})
		return
	}

	if _, err := time.Parse("2006-01-02", req.PublishDate); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format tanggal publish_date harus YYYY-MM-DD"})
		return
	}

	plan := models.ContentPlan{
		UserID:        userId,
		AuthorName:    authorName,
		PublishDate:   req.PublishDate,
		PublishTime:   strings.TrimSpace(req.PublishTime),
		Format:        strings.TrimSpace(req.Format),
		ContentPillar: strings.TrimSpace(req.ContentPillar),
		Platform:      normalizePlatform(req.Platform),
		Concept:       strings.TrimSpace(req.Concept),
		ScriptDetail:  strings.TrimSpace(req.ScriptDetail),
		Caption:       strings.TrimSpace(req.Caption),
		Reference:     strings.TrimSpace(req.Reference),
		Progress:      normalizeProgress(req.Progress),
		Goal:          strings.TrimSpace(req.Goal),
		Notes:         strings.TrimSpace(req.Notes),
	}

	if err := config.DB.Create(&plan).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menyimpan rencana konten: " + err.Error()})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Jadwal konten berhasil ditambahkan ke kalender!",
		"data":    plan,
	})
}

// BulkImportContentPlans imports multiple editorial calendar rows (e.g. from legacy Excel sheets).
func BulkImportContentPlans(c *gin.Context) {
	userId, authorName, ok := resolveAuthorName(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Unauthorized"})
		return
	}

	var req BulkImportPlansRequest
	if err := c.ShouldBindJSON(&req); err != nil || len(req.Plans) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Daftar rencana konten untuk diimpor tidak boleh kosong"})
		return
	}

	var created []models.ContentPlan
	skipped := 0

	for _, item := range req.Plans {
		if _, err := time.Parse("2006-01-02", item.PublishDate); err != nil || strings.TrimSpace(item.Concept) == "" {
			skipped++
			continue
		}

		// Avoid exact duplicates on re-import (same date, format, and concept)
		var existing models.ContentPlan
		err := config.DB.Where("publish_date = ? AND concept = ? AND format = ?",
			item.PublishDate, strings.TrimSpace(item.Concept), strings.TrimSpace(item.Format)).First(&existing).Error
		if err == nil {
			skipped++
			continue
		}

		plan := models.ContentPlan{
			UserID:        userId,
			AuthorName:    authorName,
			PublishDate:   item.PublishDate,
			PublishTime:   strings.TrimSpace(item.PublishTime),
			Format:        strings.TrimSpace(item.Format),
			ContentPillar: strings.TrimSpace(item.ContentPillar),
			Platform:      normalizePlatform(item.Platform),
			Concept:       strings.TrimSpace(item.Concept),
			ScriptDetail:  strings.TrimSpace(item.ScriptDetail),
			Caption:       strings.TrimSpace(item.Caption),
			Reference:     strings.TrimSpace(item.Reference),
			Progress:      normalizeProgress(item.Progress),
			Goal:          strings.TrimSpace(item.Goal),
			Notes:         strings.TrimSpace(item.Notes),
		}

		if err := config.DB.Create(&plan).Error; err == nil {
			created = append(created, plan)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message":        fmt.Sprintf("Berhasil mengimpor %d jadwal konten (%d dilewati/duplikat).", len(created), skipped),
		"imported_count": len(created),
		"skipped_count":  skipped,
		"data":           created,
	})
}

// UpdateContentPlan updates all fields of an existing editorial calendar row.
func UpdateContentPlan(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID rencana konten tidak valid"})
		return
	}

	var plan models.ContentPlan
	if err := config.DB.First(&plan, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Rencana konten tidak ditemukan"})
		return
	}

	var req ContentPlanInput
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Data tidak lengkap: " + err.Error()})
		return
	}

	if _, err := time.Parse("2006-01-02", req.PublishDate); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Format tanggal publish_date harus YYYY-MM-DD"})
		return
	}

	plan.PublishDate = req.PublishDate
	plan.PublishTime = strings.TrimSpace(req.PublishTime)
	plan.Format = strings.TrimSpace(req.Format)
	plan.ContentPillar = strings.TrimSpace(req.ContentPillar)
	plan.Platform = normalizePlatform(req.Platform)
	plan.Concept = strings.TrimSpace(req.Concept)
	plan.ScriptDetail = strings.TrimSpace(req.ScriptDetail)
	plan.Caption = strings.TrimSpace(req.Caption)
	plan.Reference = strings.TrimSpace(req.Reference)
	plan.Progress = normalizeProgress(req.Progress)
	plan.Goal = strings.TrimSpace(req.Goal)
	plan.Notes = strings.TrimSpace(req.Notes)

	if err := config.DB.Save(&plan).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui rencana konten"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Rencana konten berhasil diperbarui!",
		"data":    plan,
	})
}

// UpdateContentPlanProgress updates only the workflow progress status inline.
func UpdateContentPlanProgress(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	var plan models.ContentPlan
	if err := config.DB.First(&plan, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Rencana konten tidak ditemukan"})
		return
	}

	var req UpdateProgressRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Status progress wajib diisi"})
		return
	}

	plan.Progress = normalizeProgress(req.Progress)
	if err := config.DB.Save(&plan).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal memperbarui status progress"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Status progress diperbarui!",
		"data":    plan,
	})
}

// DeleteContentPlan removes an editorial calendar entry by ID.
func DeleteContentPlan(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "ID tidak valid"})
		return
	}

	var plan models.ContentPlan
	if err := config.DB.First(&plan, id).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Rencana konten tidak ditemukan"})
		return
	}

	if err := config.DB.Delete(&plan).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Gagal menghapus rencana konten"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"message": "Rencana konten berhasil dihapus"})
}
