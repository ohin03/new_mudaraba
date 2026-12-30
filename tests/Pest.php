<?php

use App\Models\Investor;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

/**
 * Create + act as a superadmin. The opening balances area and investor
 * write routes are what this exercises; superadmin bypasses permission
 * checks (see PermissionMiddleware).
 */
function actingAsSuperadmin(): User
{
    $user = User::create([
        'username' => 'test-super-'.uniqid(),
        'email' => 'super-'.uniqid().'@mudaraba.test',
        'password_hash' => bcrypt('secret'),
        'role' => 'superadmin',
        'status' => 'Active',
    ]);

    test()->actingAs($user);

    return $user;
}

/**
 * Create an investor with the minimum required fields.
 */
function makeInvestor(array $attributes = []): Investor
{
    return Investor::create(array_merge([
        'name' => 'Test Investor '.uniqid(),
        'deed_ratio' => '100',
        'status' => 'active',
    ], $attributes));
}
