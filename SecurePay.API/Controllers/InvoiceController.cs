using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SecurePay.API.DTOs;
using SecurePay.Domain.Entities;
using SecurePay.Infrastructure.Data;

namespace SecurePay.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize] // Bina token ke koi invoice nahi bana sakta
public class InvoiceController : ControllerBase
{
    private readonly AppDbContext _db;
    public InvoiceController(AppDbContext db) => _db = db;

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    [HttpPost]
    public async Task<IActionResult> Create(CreateInvoiceDto dto)
    {
        if (dto.Amount <= 0) return BadRequest(new { message = "Amount must be greater than 0" });
        var invoice = new Invoice
        {
            UserId = CurrentUserId,
            InvoiceNumber = dto.InvoiceNumber,
            Amount = dto.Amount,
            Status = "Pending"
        };
        _db.Invoices.Add(invoice);
        await _db.SaveChangesAsync();
        return Ok(invoice);
    }

    [HttpGet("my")]
    public async Task<IActionResult> MyInvoices()
    {
        var list = await _db.Invoices
            .Where(i => i.UserId == CurrentUserId)
            .OrderByDescending(i => i.CreatedAt)
            .ToListAsync();
        return Ok(list);
    }
}
