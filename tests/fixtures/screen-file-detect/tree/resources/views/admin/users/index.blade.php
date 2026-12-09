@extends('admin.layout')
@section('content')
{{ Panel::render(['model' => 'users']) }}
@endsection
